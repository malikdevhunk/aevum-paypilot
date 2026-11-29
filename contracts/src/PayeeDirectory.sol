// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IPayeeCheck} from "./IPayeeCheck.sol";

/// @title PayeeDirectory
/// @notice Local Confirmation of Payee directory for Aevum testnet.
/// @dev NOT an ERC-8004 identity registry, and NOT a post-quantum signature
///      scheme. Aevum accounts today are ECDSA: the wallet that sends
///      `register` is the account being named. The confirmation key is
///      keccak256 of the exact UTF-8 display name (no leading or trailing
///      space, no control characters, 1 to 64 bytes).
///
///      Upgrade path, when QDay publishes an open ERC-8004 registry address:
///      deploy an adapter that implements IPayeeCheck.confirm against that
///      registry, then deploy a new PayPilot pointing at the adapter. Do not
///      pretend this contract is that registry.
contract PayeeDirectory is IPayeeCheck {
    struct Record {
        bytes32 nameHash;
        uint64 updatedAt;
        bool active;
        string name;
    }

    /// @dev Visible on explorers so this contract is not mistaken for ERC-8004.
    string public constant KIND = "local-confirmation-of-payee";
    uint256 public constant MAX_NAME = 64;

    mapping(address payee => Record) private _records;

    event PayeeRegistered(address indexed payee, bytes32 indexed nameHash, string name);
    event PayeeCleared(address indexed payee);

    error BadName();

    /// @notice Claim `name` for the sending account. Replaces a previous claim.
    function register(string calldata name) external {
        bytes32 nameHash = hashName(name);
        _records[msg.sender] =
            Record({nameHash: nameHash, updatedAt: uint64(block.timestamp), active: true, name: name});
        emit PayeeRegistered(msg.sender, nameHash, name);
    }

    /// @notice Remove this account's claim. Payments that still require it will fail closed.
    function clear() external {
        if (!_records[msg.sender].active) revert BadName();
        delete _records[msg.sender];
        emit PayeeCleared(msg.sender);
    }

    /// @inheritdoc IPayeeCheck
    function confirm(address payee, bytes32 nameHash) public view returns (bool) {
        Record storage record = _records[payee];
        return record.active && nameHash != bytes32(0) && record.nameHash == nameHash;
    }

    function recordOf(address payee)
        external
        view
        returns (bytes32 nameHash, string memory name, uint64 updatedAt, bool active)
    {
        Record storage record = _records[payee];
        return (record.nameHash, record.name, record.updatedAt, record.active);
    }

    /// @notice keccak256 of the exact display name. Reverts if the name cannot be registered.
    function hashName(string calldata name) public pure returns (bytes32) {
        bytes memory raw = bytes(name);
        uint256 length = raw.length;
        if (length == 0 || length > MAX_NAME) revert BadName();
        if (raw[0] == 0x20 || raw[length - 1] == 0x20) revert BadName();
        for (uint256 i = 0; i < length; i++) {
            if (raw[i] < 0x20) revert BadName();
        }
        return keccak256(raw);
    }
}
