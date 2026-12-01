// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20Minimal} from "../src/IERC20Minimal.sol";
import {PayeeDirectory} from "../src/PayeeDirectory.sol";
import {PayPilot} from "../src/PayPilot.sol";
import {TestUSD8} from "../src/mocks/TestUSD8.sol";

/// @dev Foundry calls these handlers with fuzzed calldata. Keep them from reverting on routine paths
///      so the invariant suite can explore real state changes.
contract PayPilotHandler is Test {
    PayPilot public immutable pilot;
    TestUSD8 public immutable token;
    PayeeDirectory public immutable directory;
    address public immutable payer;
    address public immutable payee;
    bytes32 public immutable nameHash;

    constructor(
        PayPilot pilot_,
        TestUSD8 token_,
        PayeeDirectory directory_,
        address payer_,
        address payee_,
        bytes32 nameHash_
    ) {
        pilot = pilot_;
        token = token_;
        directory = directory_;
        payer = payer_;
        payee = payee_;
        nameHash = nameHash_;
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
    }

    function open(uint128 cap, uint128 per, uint32 hours_, uint128 deposit) public {
        cap = uint128(bound(cap, 1, 200_000_000));
        per = uint128(bound(per, 1, cap));
        hours_ = uint32(bound(hours_, 1, 24 * 30));
        deposit = uint128(bound(deposit, 0, 50_000_000));
        (,,, uint128 locked,,,, bool open,) = _session();
        if (open && locked != 0) return;
        vm.prank(payer);
        try pilot.openSession(cap, per, uint64(block.timestamp + hours_ * 1 hours), deposit) {} catch {}
    }

    function deposit(uint128 amount) public {
        amount = uint128(bound(amount, 1, 20_000_000));
        vm.prank(payer);
        try pilot.deposit(amount) {} catch {}
    }

    function withdraw(uint128 amount) public {
        amount = uint128(bound(amount, 1, 20_000_000));
        vm.prank(payer);
        try pilot.withdraw(amount) {} catch {}
    }

    function stage(uint128 amount, uint8 mode) public {
        amount = uint128(bound(amount, 1, 15_000_000));
        PayPilot.Mode m = mode % 2 == 0 ? PayPilot.Mode.Subscription : PayPilot.Mode.Escrow;
        vm.prank(payer);
        try pilot.stage(payee, nameHash, amount, m, "Northwind Studio", "inv") {} catch {}
    }

    function approve(uint256 salt) public {
        uint256[] memory ids = pilot.requestIdsOf(payer);
        if (ids.length == 0) return;
        uint256 id = ids[salt % ids.length];
        vm.prank(payer);
        try pilot.approve(id) {} catch {}
    }

    function release(uint256 salt) public {
        uint256[] memory ids = pilot.requestIdsOf(payer);
        if (ids.length == 0) return;
        uint256 id = ids[salt % ids.length];
        vm.prank(payer);
        try pilot.release(id) {} catch {}
    }

    function refund(uint256 salt) public {
        uint256[] memory ids = pilot.requestIdsOf(payer);
        if (ids.length == 0) return;
        uint256 id = ids[salt % ids.length];
        vm.prank(payer);
        try pilot.refund(id) {} catch {}
    }

    function reject(uint256 salt) public {
        uint256[] memory ids = pilot.requestIdsOf(payer);
        if (ids.length == 0) return;
        uint256 id = ids[salt % ids.length];
        vm.prank(payer);
        try pilot.reject(id) {} catch {}
    }

    function revoke() public {
        vm.prank(payer);
        try pilot.revoke() {} catch {}
    }

    function warpTime(uint32 hours_) public {
        hours_ = uint32(bound(hours_, 0, 40 * 24));
        vm.warp(block.timestamp + hours_ * 1 hours);
    }

    function _session()
        internal
        view
        returns (
            uint128 cap,
            uint128 per,
            uint128 balance,
            uint128 locked,
            uint128 settled,
            uint64 expiresAt,
            bool revoked,
            bool open,
            address agent
        )
    {
        return pilot.sessions(payer);
    }
}

contract PayPilotInvariantTest is Test {
    TestUSD8 internal token;
    PayeeDirectory internal directory;
    PayPilot internal pilot;
    PayPilotHandler internal handler;
    address internal payer;
    address internal payee;

    function setUp() public {
        token = new TestUSD8();
        directory = new PayeeDirectory();
        pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        payer = makeAddr("payer");
        payee = makeAddr("payee");
        token.mint(payer, 1_000_000_000);
        vm.prank(payee);
        directory.register("Northwind Studio");
        handler = new PayPilotHandler(pilot, token, directory, payer, payee, keccak256(bytes("Northwind Studio")));
        targetContract(address(handler));
    }

    function invariant_accountedEqualsPilotBalance() public view {
        assertEq(token.balanceOf(address(pilot)), pilot.accounted());
    }

    function invariant_settledAndLockedFitTheCap() public view {
        (uint128 cap,,, uint128 locked, uint128 settled,,,,) = pilot.sessions(payer);
        assertLe(uint256(settled) + uint256(locked), uint256(cap) > 0 ? cap : type(uint128).max);
    }

    function invariant_perPaymentCapDoesNotExceedCap() public view {
        (uint128 cap, uint128 per,,,,,,, ) = pilot.sessions(payer);
        if (cap == 0) return;
        assertLe(per, cap);
        assertGt(per, 0);
    }
}
