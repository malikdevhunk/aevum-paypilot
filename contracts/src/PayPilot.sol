// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20Minimal} from "./IERC20Minimal.sol";
import {IPayeeCheck} from "./IPayeeCheck.sol";

/// @title PayPilot
/// @notice Stages tUSD8 subscription payments and commercial escrows.
/// @dev The only transfers to a payee are `approve` (subscription) and
///      `release` (escrow). Both require msg.sender to be the session payer.
///      `stage` records an invoice and does not move tokens. An optional
///      session agent may call `stageFor` only. It cannot approve, release,
///      withdraw, or revoke. Caps, expiry, and revoke are enforced here.
///
///      Accounts are plain ECDSA wallets. This contract does not verify
///      post-quantum signatures.
contract PayPilot {
    enum Mode {
        Subscription,
        Escrow
    }

    enum Status {
        None,
        Staged,
        Locked,
        Settled,
        Refunded,
        Rejected
    }

    struct Session {
        uint128 cap;
        uint128 perPaymentCap;
        uint128 balance;
        uint128 locked;
        uint128 settled;
        uint64 expiresAt;
        bool revoked;
        bool open;
        /// @notice Optional key that may call `stageFor` for this payer. It cannot approve, release, withdraw, or revoke.
        address agent;
    }

    struct Request {
        address payer;
        address payee;
        bytes32 nameHash;
        uint128 amount;
        Mode mode;
        Status status;
        uint64 stagedAt;
        string payeeName;
        string memo;
    }

    /// @dev Explorer-visible label. This is a testnet payment session, not a mainnet product.
    string public constant KIND = "paypilot-session";
    uint256 public constant MAX_MEMO = 96;
    uint256 public constant MAX_NAME = 64;
    uint256 public constant MAX_SESSION = 366 days;

    IERC20Minimal public immutable token;
    IPayeeCheck public immutable payeeCheck;

    mapping(address payer => Session) public sessions;
    mapping(uint256 requestId => Request) private _requests;
    mapping(address payer => uint256[]) private _ids;

    uint256 public nextRequestId = 1;
    /// @notice Token units this contract has credited to sessions. Direct transfers are stuck.
    uint256 public accounted;

    uint256 private _guard = 1;

    event SessionOpened(
        address indexed payer, uint128 cap, uint128 perPaymentCap, uint64 expiresAt, uint256 deposited
    );
    event Deposited(address indexed payer, uint256 amount);
    event Withdrawn(address indexed payer, uint256 amount);
    event SessionRevoked(address indexed payer);
    event AgentSet(address indexed payer, address indexed agent);
    event Staged(
        uint256 indexed requestId,
        address indexed payer,
        address indexed payee,
        uint256 amount,
        Mode mode,
        bytes32 nameHash,
        string payeeName,
        string memo
    );
    event Rejected(uint256 indexed requestId, address indexed payer);
    event EscrowLocked(
        uint256 indexed requestId, address indexed payer, address indexed payee, uint256 amount
    );
    /// @notice Explorer-visible receipt. Emitted only when tUSD8 is transferred to the payee.
    event Receipt(
        uint256 indexed requestId,
        address indexed payer,
        address indexed payee,
        uint256 amount,
        bytes32 nameHash,
        Mode mode,
        string payeeName,
        string memo
    );
    event Refunded(uint256 indexed requestId, address indexed payer, uint256 amount);

    error ZeroAddress();
    error ZeroAmount();
    error BadSession();
    error SessionClosed();
    error SessionBusy();
    error Expired();
    error Revoked();
    error CapExceeded();
    error PayeeNotConfirmed();
    error BadRequest();
    error InsufficientBalance();
    error TransferFailed();
    error Reentrancy();
    error MemoTooLong();
    error BadName();
    error NotAuthorized();

    modifier nonReentrant() {
        if (_guard != 1) revert Reentrancy();
        _guard = 2;
        _;
        _guard = 1;
    }

    constructor(IERC20Minimal token_, IPayeeCheck payeeCheck_) {
        if (address(token_) == address(0) || address(payeeCheck_) == address(0)) revert ZeroAddress();
        token = token_;
        payeeCheck = payeeCheck_;
    }

    /// @notice Open or replace a session. Fails while escrow is locked.
    /// @dev Replacing a session resets `settled` so the new cap is a fresh budget.
    ///      The payer is the only person who can do this. Deposit may be zero.
    function openSession(uint128 cap, uint128 perPaymentCap, uint64 expiresAt, uint256 depositAmount)
        external
        nonReentrant
    {
        if (cap == 0 || perPaymentCap == 0 || perPaymentCap > cap) revert BadSession();
        if (expiresAt <= block.timestamp || expiresAt > block.timestamp + MAX_SESSION) revert BadSession();

        Session storage session = sessions[msg.sender];
        if (session.locked != 0) revert SessionBusy();

        session.cap = cap;
        session.perPaymentCap = perPaymentCap;
        session.settled = 0;
        session.expiresAt = expiresAt;
        session.revoked = false;
        session.open = true;

        uint256 received = _pull(msg.sender, depositAmount);
        session.balance += _to128(received);
        emit SessionOpened(msg.sender, cap, perPaymentCap, expiresAt, received);
        if (received != 0) emit Deposited(msg.sender, received);
    }

    /// @notice Add tUSD8 to a live session. Does not raise the cap.
    function deposit(uint256 amount) external nonReentrant {
        Session storage session = sessions[msg.sender];
        _requireLive(session);
        uint256 received = _pull(msg.sender, amount);
        if (received == 0) revert ZeroAmount();
        session.balance += _to128(received);
        emit Deposited(msg.sender, received);
    }

    /// @notice Take uncommitted tUSD8 back. Locked escrow is not withdrawable.
    function withdraw(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        Session storage session = sessions[msg.sender];
        if (!session.open) revert SessionClosed();
        if (amount > session.balance) revert InsufficientBalance();
        session.balance -= _to128(amount);
        accounted -= amount;
        _push(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    /// @notice One-shot stop. Blocks stage, approve, and release. Refund and withdraw still work.
    function revoke() external {
        Session storage session = sessions[msg.sender];
        if (!session.open || session.revoked) revert SessionClosed();
        session.revoked = true;
        emit SessionRevoked(msg.sender);
    }

    /// @notice Grant or clear a staging-only agent for this payer's live session.
    function setAgent(address agent_) external {
        Session storage session = sessions[msg.sender];
        _requireLive(session);
        session.agent = agent_;
        emit AgentSet(msg.sender, agent_);
    }

    /// @notice Record an invoice. Does not transfer tUSD8.
    /// @param nameHash keccak256 of `payeeName`. Must match the payee directory now.
    function stage(
        address payee,
        bytes32 nameHash,
        uint128 amount,
        Mode mode,
        string calldata payeeName,
        string calldata memo
    ) external returns (uint256 requestId) {
        requestId = _stage(msg.sender, payee, nameHash, amount, mode, payeeName, memo);
    }

    /// @notice Stage an invoice for `payer`. Only the payer or that session's agent may call this.
    function stageFor(
        address payer,
        address payee,
        bytes32 nameHash,
        uint128 amount,
        Mode mode,
        string calldata payeeName,
        string calldata memo
    ) external returns (uint256 requestId) {
        Session storage session = sessions[payer];
        if (msg.sender != payer && msg.sender != session.agent) revert NotAuthorized();
        requestId = _stage(payer, payee, nameHash, amount, mode, payeeName, memo);
    }

    function _stage(
        address payer,
        address payee,
        bytes32 nameHash,
        uint128 amount,
        Mode mode,
        string calldata payeeName,
        string calldata memo
    ) internal returns (uint256 requestId) {
        if (payer == address(0) || payee == address(0) || amount == 0) revert ZeroAmount();
        if (bytes(memo).length > MAX_MEMO) revert MemoTooLong();
        if (bytes(payeeName).length == 0 || bytes(payeeName).length > MAX_NAME) revert BadName();
        if (keccak256(bytes(payeeName)) != nameHash) revert PayeeNotConfirmed();

        Session storage session = sessions[payer];
        _requireLive(session);
        if (amount > session.perPaymentCap) revert CapExceeded();
        if (uint256(session.settled) + uint256(session.locked) + uint256(amount) > uint256(session.cap)) {
            revert CapExceeded();
        }
        if (!payeeCheck.confirm(payee, nameHash)) revert PayeeNotConfirmed();

        requestId = nextRequestId++;
        _requests[requestId] = Request({
            payer: payer,
            payee: payee,
            nameHash: nameHash,
            amount: amount,
            mode: mode,
            status: Status.Staged,
            stagedAt: uint64(block.timestamp),
            payeeName: payeeName,
            memo: memo
        });
        _ids[payer].push(requestId);
        emit Staged(requestId, payer, payee, amount, mode, nameHash, payeeName, memo);
    }

    /// @notice Drop a staged invoice. No tokens move.
    function reject(uint256 requestId) external {
        Request storage request = _requests[requestId];
        if (request.payer != msg.sender || request.status != Status.Staged) revert BadRequest();
        request.status = Status.Rejected;
        emit Rejected(requestId, msg.sender);
    }

    /// @notice Human approval. Subscription pays the payee. Escrow only locks funds inside this contract.
    function approve(uint256 requestId) external nonReentrant {
        Request storage request = _requests[requestId];
        if (request.payer != msg.sender || request.status != Status.Staged) revert BadRequest();

        Session storage session = sessions[msg.sender];
        _requireLive(session);
        if (request.amount > session.perPaymentCap) revert CapExceeded();
        if (
            uint256(session.settled) + uint256(session.locked) + uint256(request.amount)
                > uint256(session.cap)
        ) {
            revert CapExceeded();
        }
        if (request.amount > session.balance) revert InsufficientBalance();
        if (!payeeCheck.confirm(request.payee, request.nameHash)) revert PayeeNotConfirmed();

        // State first. A token callback cannot observe a still-staged request.
        session.balance -= request.amount;
        if (request.mode == Mode.Subscription) {
            session.settled += request.amount;
            request.status = Status.Settled;
            accounted -= request.amount;
            _push(request.payee, request.amount);
            emit Receipt(
                requestId,
                msg.sender,
                request.payee,
                request.amount,
                request.nameHash,
                request.mode,
                request.payeeName,
                request.memo
            );
        } else {
            session.locked += request.amount;
            request.status = Status.Locked;
            emit EscrowLocked(requestId, msg.sender, request.payee, request.amount);
        }
    }

    /// @notice Second human approval for escrow. This is the transfer to the payee.
    function release(uint256 requestId) external nonReentrant {
        Request storage request = _requests[requestId];
        if (request.payer != msg.sender || request.status != Status.Locked || request.mode != Mode.Escrow) {
            revert BadRequest();
        }

        Session storage session = sessions[msg.sender];
        if (!session.open || session.revoked) revert Revoked();
        if (block.timestamp >= session.expiresAt) revert Expired();
        if (!payeeCheck.confirm(request.payee, request.nameHash)) revert PayeeNotConfirmed();

        session.locked -= request.amount;
        session.settled += request.amount;
        request.status = Status.Settled;
        accounted -= request.amount;
        _push(request.payee, request.amount);
        emit Receipt(
            requestId,
            msg.sender,
            request.payee,
            request.amount,
            request.nameHash,
            request.mode,
            request.payeeName,
            request.memo
        );
    }

    /// @notice Return locked escrow to the session balance. Allowed after revoke or expiry.
    function refund(uint256 requestId) external nonReentrant {
        Request storage request = _requests[requestId];
        if (request.payer != msg.sender || request.status != Status.Locked) revert BadRequest();
        Session storage session = sessions[msg.sender];
        if (!session.open) revert SessionClosed();
        session.locked -= request.amount;
        session.balance += request.amount;
        request.status = Status.Refunded;
        emit Refunded(requestId, msg.sender, request.amount);
    }

    function requestOf(uint256 requestId) external view returns (Request memory) {
        return _requests[requestId];
    }

    function requestIdsOf(address payer) external view returns (uint256[] memory) {
        return _ids[payer];
    }

    function _requireLive(Session storage session) internal view {
        if (!session.open) revert SessionClosed();
        if (session.revoked) revert Revoked();
        if (block.timestamp >= session.expiresAt) revert Expired();
    }

    function _pull(address from, uint256 amount) internal returns (uint256 received) {
        if (amount == 0) return 0;
        uint256 beforeBalance = token.balanceOf(address(this));
        _call(address(token), abi.encodeCall(IERC20Minimal.transferFrom, (from, address(this), amount)));
        received = token.balanceOf(address(this)) - beforeBalance;
        accounted += received;
    }

    function _push(address to, uint256 amount) internal {
        _call(address(token), abi.encodeCall(IERC20Minimal.transfer, (to, amount)));
    }

    function _call(address target, bytes memory data) internal {
        (bool ok, bytes memory ret) = target.call(data);
        if (!ok || (ret.length != 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }

    function _to128(uint256 value) internal pure returns (uint128) {
        if (value > type(uint128).max) revert BadSession();
        return uint128(value);
    }
}
