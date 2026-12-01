// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20Minimal} from "../src/IERC20Minimal.sol";
import {PayeeDirectory} from "../src/PayeeDirectory.sol";
import {PayPilot} from "../src/PayPilot.sol";
import {TestUSD8} from "../src/mocks/TestUSD8.sol";
import {ReentrantUSD8} from "../src/mocks/ReentrantUSD8.sol";

contract PayPilotSecurityTest is Test {
    uint128 internal constant CAP = 50_000_000;
    uint128 internal constant PER = 15_000_000;
    uint256 internal constant DEPOSIT = 20_000_000;

    function test_reentrancyOnApproveIsBlocked() public {
        ReentrantUSD8 token = new ReentrantUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        token.mint(payer, 1_000_000_000);
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.prank(payee);
        directory.register("Northwind Studio");
        bytes32 nameHash = keccak256(bytes("Northwind Studio"));

        vm.prank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 3 days), DEPOSIT);
        vm.prank(payer);
        uint256 id = pilot.stage(payee, nameHash, 2_000_000, PayPilot.Mode.Subscription, "Northwind Studio", "");

        token.setAttack(pilot, id, 0, ReentrantUSD8.Attack.Approve);
        uint256 payeeBefore = token.balanceOf(payee);
        vm.prank(payer);
        // The inner reentrant approve hits the guard and reverts. PayPilot wraps
        // any failed token call as TransferFailed, so the outer approve also reverts
        // and no tUSD8 leaves the session.
        vm.expectRevert(PayPilot.TransferFailed.selector);
        pilot.approve(id);
        assertEq(token.balanceOf(payee), payeeBefore);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Staged));
    }

    function test_reentrancyOnReleaseIsBlocked() public {
        ReentrantUSD8 token = new ReentrantUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        token.mint(payer, 1_000_000_000);
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.prank(payee);
        directory.register("Northwind Studio");
        bytes32 nameHash = keccak256(bytes("Northwind Studio"));

        vm.prank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 3 days), DEPOSIT);
        vm.prank(payer);
        uint256 id = pilot.stage(payee, nameHash, 2_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "");
        vm.prank(payer);
        pilot.approve(id);

        token.setAttack(pilot, id, 0, ReentrantUSD8.Attack.Release);
        uint256 payeeBefore = token.balanceOf(payee);
        vm.prank(payer);
        vm.expectRevert(PayPilot.TransferFailed.selector);
        pilot.release(id);
        assertEq(token.balanceOf(payee), payeeBefore);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Locked));
    }

    function test_agentCannotMoveFundsOrRevoke() public {
        TestUSD8 token = new TestUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        address agent = makeAddr("agent");
        token.mint(payer, 1_000_000_000);
        vm.startPrank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.stopPrank();
        vm.prank(payee);
        directory.register("Northwind Studio");
        bytes32 nameHash = keccak256(bytes("Northwind Studio"));

        vm.startPrank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 3 days), DEPOSIT);
        pilot.setAgent(agent);
        uint256 id = pilot.stage(payee, nameHash, 3_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "");
        pilot.approve(id);
        vm.stopPrank();

        vm.startPrank(agent);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.withdraw(1);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.revoke();
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.release(id);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.refund(id);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.setAgent(agent);
        vm.stopPrank();
    }

    function testFuzz_stageRejectedAbovePerPaymentCap(uint128 amount) public {
        amount = uint128(bound(amount, uint256(PER) + 1, type(uint128).max));
        TestUSD8 token = new TestUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        token.mint(payer, type(uint256).max / 2);
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.prank(payee);
        directory.register("Northwind Studio");
        vm.prank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 3 days), DEPOSIT);
        vm.prank(payer);
        vm.expectRevert(PayPilot.CapExceeded.selector);
        pilot.stage(payee, keccak256(bytes("Northwind Studio")), amount, PayPilot.Mode.Escrow, "Northwind Studio", "");
    }

    function testFuzz_openSessionBounds(uint128 cap, uint128 per, uint32 hours_) public {
        cap = uint128(bound(cap, 0, 200_000_000));
        per = uint128(bound(per, 0, 200_000_000));
        hours_ = uint32(bound(hours_, 0, 400 * 24));
        TestUSD8 token = new TestUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        uint64 expiresAt = uint64(block.timestamp + uint256(hours_) * 1 hours);
        bool bad = cap == 0 || per == 0 || per > cap || expiresAt <= block.timestamp
            || expiresAt > block.timestamp + 366 days;
        vm.prank(payer);
        if (bad) {
            vm.expectRevert(PayPilot.BadSession.selector);
            pilot.openSession(cap, per, expiresAt, 0);
        } else {
            pilot.openSession(cap, per, expiresAt, 0);
            (uint128 gotCap, uint128 gotPer,,,,,, bool open,) = pilot.sessions(payer);
            assertEq(gotCap, cap);
            assertEq(gotPer, per);
            assertTrue(open);
        }
    }

    function test_strangerCannotRejectOrSetAgent() public {
        TestUSD8 token = new TestUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        address stranger = makeAddr("stranger");
        token.mint(payer, 1_000_000_000);
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.prank(payee);
        directory.register("Northwind Studio");
        vm.prank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 3 days), DEPOSIT);
        vm.prank(payer);
        uint256 id = pilot.stage(
            payee, keccak256(bytes("Northwind Studio")), 1_000_000, PayPilot.Mode.Escrow, "Northwind Studio", ""
        );
        vm.prank(stranger);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.reject(id);
        vm.prank(stranger);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.setAgent(stranger);
        vm.prank(stranger);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.deposit(1);
    }

    function test_secondApproveFailsWhenCapIsConsumed() public {
        TestUSD8 token = new TestUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        token.mint(payer, 1_000_000_000);
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.prank(payee);
        directory.register("Northwind Studio");
        vm.startPrank(payer);
        // cap 10, per 8, two staged 8 each
        pilot.openSession(10_000_000, 8_000_000, uint64(block.timestamp + 3 days), 10_000_000);
        bytes32 nameHash = keccak256(bytes("Northwind Studio"));
        uint256 first = pilot.stage(payee, nameHash, 8_000_000, PayPilot.Mode.Subscription, "Northwind Studio", "a");
        uint256 second = pilot.stage(payee, nameHash, 8_000_000, PayPilot.Mode.Subscription, "Northwind Studio", "b");
        pilot.approve(first);
        vm.expectRevert(PayPilot.CapExceeded.selector);
        pilot.approve(second);
        vm.stopPrank();
    }

    function test_stageAndApproveAfterExpiryRevert_refundStillWorks() public {
        TestUSD8 token = new TestUSD8();
        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        token.mint(payer, 1_000_000_000);
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.prank(payee);
        directory.register("Northwind Studio");
        vm.startPrank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 1 days), DEPOSIT);
        bytes32 nameHash = keccak256(bytes("Northwind Studio"));
        uint256 id = pilot.stage(payee, nameHash, 2_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "");
        pilot.approve(id);
        vm.warp(block.timestamp + 2 days);
        vm.expectRevert(PayPilot.Expired.selector);
        pilot.stage(payee, nameHash, 1_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "");
        vm.expectRevert(PayPilot.Expired.selector);
        pilot.release(id);
        pilot.refund(id);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Refunded));
        vm.stopPrank();
    }
}
