// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20Minimal} from "../src/IERC20Minimal.sol";
import {PayeeDirectory} from "../src/PayeeDirectory.sol";
import {PayPilot} from "../src/PayPilot.sol";
import {TestUSD8} from "../src/mocks/TestUSD8.sol";

contract PayPilotTest is Test {
    uint128 internal constant CAP = 50_000_000;
    uint128 internal constant PER = 15_000_000;
    uint256 internal constant DEPOSIT = 20_000_000;

    TestUSD8 internal token;
    PayeeDirectory internal directory;
    PayPilot internal pilot;
    address internal payer;
    address internal payee;
    bytes32 internal nameHash;

    function setUp() public {
        token = new TestUSD8();
        directory = new PayeeDirectory();
        pilot = new PayPilot(IERC20Minimal(address(token)), directory);
        payer = makeAddr("payer");
        payee = makeAddr("payee");
        token.mint(payer, 1_000_000_000);
        vm.prank(payer);
        token.approve(address(pilot), type(uint256).max);
        vm.prank(payee);
        directory.register("Northwind Studio");
        nameHash = keccak256(bytes("Northwind Studio"));
    }

    function test_directory_confirmExactName() public view {
        assertTrue(directory.confirm(payee, nameHash));
        assertFalse(directory.confirm(payee, keccak256("Northwind")));
        assertEq(directory.KIND(), "local-confirmation-of-payee");
        assertEq(pilot.KIND(), "paypilot-session");
    }

    function test_directory_rejectsBadNames(uint8 pick) public {
        string memory bad =
            pick % 4 == 0 ? "" : pick % 4 == 1 ? " leading" : pick % 4 == 2 ? "trailing " : "bad\nname";
        vm.prank(payee);
        vm.expectRevert(PayeeDirectory.BadName.selector);
        directory.register(bad);
    }

    function test_directory_nameLengthBounds() public {
        string memory ok = _repeat("a", 64);
        vm.prank(payee);
        directory.register(ok);
        assertTrue(directory.confirm(payee, keccak256(bytes(ok))));

        vm.prank(payee);
        vm.expectRevert(PayeeDirectory.BadName.selector);
        directory.register(_repeat("b", 65));
    }

    function test_directory_replaceAndClear() public {
        bytes32 oldHash = nameHash;
        vm.prank(payee);
        directory.register("Northwind Films");
        assertFalse(directory.confirm(payee, oldHash));
        assertTrue(directory.confirm(payee, keccak256("Northwind Films")));

        vm.prank(payee);
        directory.clear();
        assertFalse(directory.confirm(payee, keccak256("Northwind Films")));
        vm.prank(payee);
        vm.expectRevert(PayeeDirectory.BadName.selector);
        directory.clear();
    }

    function test_directory_sameNameIsPerAddress() public {
        address other = makeAddr("other");
        assertFalse(directory.confirm(other, nameHash));
        vm.prank(other);
        directory.register("Northwind Studio");
        assertTrue(directory.confirm(other, nameHash));
        assertTrue(directory.confirm(payee, nameHash));
    }

    function test_stageDoesNotMoveTokens() public {
        _open();
        uint256 payerBefore = token.balanceOf(payer);
        uint256 payeeBefore = token.balanceOf(payee);
        uint256 pilotBefore = token.balanceOf(address(pilot));

        uint256 id = _stage(12_500_000, PayPilot.Mode.Escrow);
        PayPilot.Request memory request = pilot.requestOf(id);
        assertEq(uint8(request.status), uint8(PayPilot.Status.Staged));
        assertEq(request.payee, payee);
        assertEq(request.memo, "Milestone 1 brand film");
        assertEq(token.balanceOf(payer), payerBefore);
        assertEq(token.balanceOf(payee), payeeBefore);
        assertEq(token.balanceOf(address(pilot)), pilotBefore);
        _books();
    }

    function test_subscriptionPaysOnApprove() public {
        _open();
        uint256 id = _stage(4_000_000, PayPilot.Mode.Subscription);
        vm.prank(payer);
        pilot.approve(id);

        PayPilot.Request memory request = pilot.requestOf(id);
        assertEq(uint8(request.status), uint8(PayPilot.Status.Settled));
        assertEq(token.balanceOf(payee), 4_000_000);
        (,, uint128 balance, uint128 locked, uint128 settled,,,,) = pilot.sessions(payer);
        assertEq(balance, DEPOSIT - 4_000_000);
        assertEq(locked, 0);
        assertEq(settled, 4_000_000);
        _books();
    }

    function test_escrowLocksThenReleases() public {
        _open();
        uint256 id = _stage(12_500_000, PayPilot.Mode.Escrow);

        vm.prank(payer);
        pilot.approve(id);
        assertEq(token.balanceOf(payee), 0);
        (,, uint128 balance, uint128 locked,,,,,) = pilot.sessions(payer);
        assertEq(balance, DEPOSIT - 12_500_000);
        assertEq(locked, 12_500_000);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Locked));

        vm.prank(payer);
        pilot.release(id);
        assertEq(token.balanceOf(payee), 12_500_000);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Settled));
        (,, balance, locked,,,,,) = pilot.sessions(payer);
        assertEq(balance, DEPOSIT - 12_500_000);
        assertEq(locked, 0);
        _books();
    }

    function test_strangerCannotApproveOrRelease() public {
        _open();
        uint256 id = _stage(12_500_000, PayPilot.Mode.Escrow);
        address stranger = makeAddr("stranger");

        vm.prank(stranger);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.approve(id);

        vm.prank(payee);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.approve(id);

        vm.prank(payer);
        pilot.approve(id);

        vm.prank(payee);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.release(id);
        vm.prank(stranger);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.withdraw(1);
    }

    function test_revokeBlocksApproveAndRelease_refundStillWorks() public {
        _open();
        uint256 stagedId = _stage(1_000_000, PayPilot.Mode.Subscription);
        uint256 lockedId = _stage(2_000_000, PayPilot.Mode.Escrow);
        vm.prank(payer);
        pilot.approve(lockedId);

        vm.prank(payer);
        pilot.revoke();

        vm.prank(payer);
        vm.expectRevert(PayPilot.Revoked.selector);
        pilot.approve(stagedId);
        vm.prank(payer);
        vm.expectRevert(PayPilot.Revoked.selector);
        pilot.release(lockedId);
        vm.prank(payer);
        vm.expectRevert(PayPilot.Revoked.selector);
        pilot.stage(payee, nameHash, 1_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "again");

        vm.prank(payer);
        pilot.refund(lockedId);
        (,, uint128 balance, uint128 locked,,,,,) = pilot.sessions(payer);
        assertEq(locked, 0);
        assertEq(balance, DEPOSIT);
        assertEq(token.balanceOf(payee), 0);

        vm.prank(payer);
        pilot.withdraw(DEPOSIT);
        assertEq(token.balanceOf(address(pilot)), 0);
        assertEq(pilot.accounted(), 0);
    }

    function test_expiryBlocksSettlement_refundWorks() public {
        _open();
        uint256 id = _stage(2_000_000, PayPilot.Mode.Escrow);
        vm.prank(payer);
        pilot.approve(id);

        (,,,,, uint64 expiresAt,,,) = pilot.sessions(payer);
        vm.warp(expiresAt);

        vm.prank(payer);
        vm.expectRevert(PayPilot.Expired.selector);
        pilot.release(id);
        vm.prank(payer);
        vm.expectRevert(PayPilot.Expired.selector);
        pilot.stage(payee, nameHash, 1_000_000, PayPilot.Mode.Subscription, "Northwind Studio", "after expiry");

        vm.prank(payer);
        pilot.refund(id);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Refunded));
        vm.prank(payer);
        pilot.withdraw(DEPOSIT);
        _books();
    }

    function test_caps() public {
        vm.prank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 3 days), 50_000_000);

        vm.prank(payer);
        vm.expectRevert(PayPilot.CapExceeded.selector);
        pilot.stage(payee, nameHash, PER + 1, PayPilot.Mode.Subscription, "Northwind Studio", "too big");

        _pay(15_000_000);
        _pay(15_000_000);
        _pay(15_000_000);
        _pay(5_000_000);
        vm.prank(payer);
        vm.expectRevert(PayPilot.CapExceeded.selector);
        pilot.stage(payee, nameHash, 1, PayPilot.Mode.Subscription, "Northwind Studio", "over");
        _books();
    }

    function test_stagedRequestsDoNotReserveTheCap() public {
        vm.prank(payer);
        pilot.openSession(10_000_000, 10_000_000, uint64(block.timestamp + 1 days), 10_000_000);
        uint256 a = _stage(8_000_000, PayPilot.Mode.Subscription);
        uint256 b = _stage(8_000_000, PayPilot.Mode.Subscription);
        vm.prank(payer);
        pilot.approve(a);
        vm.prank(payer);
        vm.expectRevert(PayPilot.CapExceeded.selector);
        pilot.approve(b);
    }

    function test_payeeMustMatchAtStageAndAgainAtSettlement() public {
        _open();
        vm.prank(payer);
        vm.expectRevert(PayPilot.PayeeNotConfirmed.selector);
        pilot.stage(payee, keccak256("Other"), 1_000_000, PayPilot.Mode.Escrow, "Other", "nope");

        vm.prank(payer);
        vm.expectRevert(PayPilot.PayeeNotConfirmed.selector);
        pilot.stage(payee, nameHash, 1_000_000, PayPilot.Mode.Escrow, "Different Name", "hash lie");

        uint256 id = _stage(1_000_000, PayPilot.Mode.Escrow);
        vm.prank(payee);
        directory.clear();
        vm.prank(payer);
        vm.expectRevert(PayPilot.PayeeNotConfirmed.selector);
        pilot.approve(id);

        vm.prank(payee);
        directory.register("Northwind Studio");
        vm.prank(payer);
        pilot.approve(id);
        vm.prank(payee);
        directory.clear();
        vm.prank(payer);
        vm.expectRevert(PayPilot.PayeeNotConfirmed.selector);
        pilot.release(id);
        vm.prank(payer);
        pilot.refund(id);
        assertEq(token.balanceOf(payee), 0);
    }

    function test_rejectAndDoubleApprove() public {
        _open();
        uint256 id = _stage(1_000_000, PayPilot.Mode.Subscription);
        vm.prank(payer);
        pilot.reject(id);
        vm.prank(payer);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.approve(id);

        uint256 paid = _stage(1_000_000, PayPilot.Mode.Subscription);
        vm.prank(payer);
        pilot.approve(paid);
        vm.prank(payer);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.approve(paid);
        vm.prank(payer);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.release(paid);
    }

    function test_cannotWithdrawLockedFunds() public {
        _open();
        uint256 id = _stage(12_500_000, PayPilot.Mode.Escrow);
        vm.prank(payer);
        pilot.approve(id);
        vm.prank(payer);
        vm.expectRevert(PayPilot.InsufficientBalance.selector);
        pilot.withdraw(DEPOSIT);
        vm.prank(payer);
        pilot.withdraw(DEPOSIT - 12_500_000);
        (,, uint128 balance, uint128 locked,,,,,) = pilot.sessions(payer);
        assertEq(balance, 0);
        assertEq(locked, 12_500_000);
        _books();
    }

    function test_reopenBlockedWhileLocked() public {
        _open();
        uint256 id = _stage(1_000_000, PayPilot.Mode.Escrow);
        vm.prank(payer);
        pilot.approve(id);
        vm.prank(payer);
        pilot.revoke();
        vm.prank(payer);
        vm.expectRevert(PayPilot.SessionBusy.selector);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 2 days), 0);

        vm.prank(payer);
        pilot.refund(id);
        vm.prank(payer);
        pilot.openSession(10_000_000, 5_000_000, uint64(block.timestamp + 2 days), 0);
        (uint128 cap, uint128 per,, uint128 locked, uint128 settled,, bool revoked, bool open,) =
            pilot.sessions(payer);
        assertEq(cap, 10_000_000);
        assertEq(per, 5_000_000);
        assertEq(locked, 0);
        assertEq(settled, 0);
        assertFalse(revoked);
        assertTrue(open);
    }

    function test_approveNeedsBalance() public {
        vm.prank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 1 days), 0);
        uint256 id = _stage(1_000_000, PayPilot.Mode.Subscription);
        vm.prank(payer);
        vm.expectRevert(PayPilot.InsufficientBalance.selector);
        pilot.approve(id);
        assertEq(token.balanceOf(payee), 0);
    }

    function test_badSessionParameters() public {
        vm.startPrank(payer);
        vm.expectRevert(PayPilot.BadSession.selector);
        pilot.openSession(0, 1, uint64(block.timestamp + 1 days), 0);
        vm.expectRevert(PayPilot.BadSession.selector);
        pilot.openSession(10, 11, uint64(block.timestamp + 1 days), 0);
        vm.expectRevert(PayPilot.BadSession.selector);
        pilot.openSession(10, 10, uint64(block.timestamp), 0);
        vm.expectRevert(PayPilot.BadSession.selector);
        pilot.openSession(10, 10, uint64(block.timestamp + 367 days), 0);
        vm.stopPrank();
    }

    function test_memoTooLong() public {
        _open();
        vm.prank(payer);
        vm.expectRevert(PayPilot.MemoTooLong.selector);
        pilot.stage(payee, nameHash, 1_000_000, PayPilot.Mode.Escrow, "Northwind Studio", _repeat("m", 97));
    }

    function test_stageWithoutSession() public {
        address fresh = makeAddr("fresh");
        vm.prank(fresh);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.stage(payee, nameHash, 1, PayPilot.Mode.Escrow, "Northwind Studio", "");
    }

    function test_zeroAddressConstructor() public {
        vm.expectRevert(PayPilot.ZeroAddress.selector);
        new PayPilot(IERC20Minimal(address(token)), PayeeDirectory(address(0)));
    }

    function test_depositWithdrawRoundTrip() public {
        _open();
        vm.prank(payer);
        pilot.deposit(5_000_000);
        vm.prank(payer);
        pilot.withdraw(25_000_000);
        (,, uint128 balance,,,,,,) = pilot.sessions(payer);
        assertEq(balance, 0);
        assertEq(token.balanceOf(address(pilot)), 0);
        _books();
    }

    function test_idsListedForPayerOnly() public {
        _open();
        uint256 id = _stage(1_000_000, PayPilot.Mode.Escrow);
        uint256[] memory ids = pilot.requestIdsOf(payer);
        assertEq(ids.length, 1);
        assertEq(ids[0], id);
        assertEq(pilot.requestIdsOf(payee).length, 0);
    }

    function _pay(uint128 amount) internal {
        uint256 id = _stage(amount, PayPilot.Mode.Subscription);
        vm.prank(payer);
        pilot.approve(id);
    }

    function _open() internal {
        vm.prank(payer);
        pilot.openSession(CAP, PER, uint64(block.timestamp + 3 days), DEPOSIT);
    }

    function _stage(uint128 amount, PayPilot.Mode mode) internal returns (uint256 id) {
        vm.prank(payer);
        id = pilot.stage(payee, nameHash, amount, mode, "Northwind Studio", "Milestone 1 brand film");
    }

    function _books() internal view {
        assertEq(token.balanceOf(address(pilot)), pilot.accounted());
    }

    function _repeat(string memory unit, uint256 count) internal pure returns (string memory out) {
        for (uint256 i = 0; i < count; i++) {
            out = string.concat(out, unit);
        }
    }
    function test_agentCanStageButCannotApprove() public {
        address agent = makeAddr("agent");
        _open();
        vm.prank(payer);
        pilot.setAgent(agent);

        (,,,,,,,, address gotAgent) = pilot.sessions(payer);
        assertEq(gotAgent, agent);

        vm.prank(agent);
        uint256 id = pilot.stageFor(payer, payee, nameHash, 2_000_000, PayPilot.Mode.Subscription, "Northwind Studio", "seat");
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Staged));
        assertEq(pilot.requestOf(id).payer, payer);
        assertEq(token.balanceOf(payee), 0);

        vm.prank(agent);
        vm.expectRevert(PayPilot.BadRequest.selector);
        pilot.approve(id);

        vm.prank(agent);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.revoke();

        vm.prank(payer);
        pilot.approve(id);
        assertEq(token.balanceOf(payee), 2_000_000);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Settled));
        _books();
    }

    function test_strangerCannotStageFor() public {
        _open();
        address stranger = makeAddr("stranger");
        vm.prank(stranger);
        vm.expectRevert(PayPilot.NotAuthorized.selector);
        pilot.stageFor(payer, payee, nameHash, 1_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "");
    }

    function test_clearingAgentStopsStageFor() public {
        address agent = makeAddr("agent");
        _open();
        vm.prank(payer);
        pilot.setAgent(agent);
        vm.prank(payer);
        pilot.setAgent(address(0));
        vm.prank(agent);
        vm.expectRevert(PayPilot.NotAuthorized.selector);
        pilot.stageFor(payer, payee, nameHash, 1_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "");
        // payer can still stage
        vm.prank(payer);
        uint256 id = pilot.stageFor(payer, payee, nameHash, 1_000_000, PayPilot.Mode.Escrow, "Northwind Studio", "");
        assertEq(id, 1);
    }

    function test_setAgentRequiresLiveSession() public {
        vm.prank(payer);
        vm.expectRevert(PayPilot.SessionClosed.selector);
        pilot.setAgent(makeAddr("agent"));
    }

}
