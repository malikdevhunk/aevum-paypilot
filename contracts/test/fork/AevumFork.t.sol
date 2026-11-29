// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {PayeeDirectory} from "../../src/PayeeDirectory.sol";
import {PayPilot} from "../../src/PayPilot.sol";
import {IERC20Minimal} from "../../src/IERC20Minimal.sol";

interface IKnownToken is IERC20Minimal {
    function decimals() external view returns (uint8);
    function name() external view returns (string memory);
    function approve(address spender, uint256 amount) external returns (bool);
}

/// @notice The escrow flow against the real tUSD8. Skipped unless this test
///         runs on a fork of Aevum (chain id 44005).
///         forge test --match-contract AevumForkTest --fork-url aevum
contract AevumForkTest is Test {
    IKnownToken constant TUSD8 = IKnownToken(0x456569838f1d43009A91ebA4263147Afd7233483);

    function test_fork_realTusd8Escrow() public {
        if (block.chainid != 44005) vm.skip(true, "run with --fork-url aevum");

        assertEq(TUSD8.decimals(), 6);
        assertEq(TUSD8.name(), "tUSD8");
        assertGt(address(TUSD8).code.length, 0);

        PayeeDirectory directory = new PayeeDirectory();
        PayPilot pilot = new PayPilot(TUSD8, directory);

        address payer = makeAddr("payer");
        address payee = makeAddr("payee");
        deal(address(TUSD8), payer, 30_000_000);

        vm.startPrank(payee);
        directory.register("Northwind Studio");
        vm.stopPrank();

        vm.startPrank(payer);
        TUSD8.approve(address(pilot), 20_000_000);
        pilot.openSession(20_000_000, 15_000_000, uint64(block.timestamp + 1 days), 20_000_000);
        bytes32 nameHash = keccak256("Northwind Studio");
        uint256 id =
            pilot.stage(payee, nameHash, 12_500_000, PayPilot.Mode.Escrow, "Northwind Studio", "fork escrow");
        assertEq(TUSD8.balanceOf(payee), 0);
        assertEq(TUSD8.balanceOf(address(pilot)), 20_000_000);

        pilot.approve(id);
        assertEq(TUSD8.balanceOf(payee), 0, "approve must not pay an escrow");

        pilot.release(id);
        vm.stopPrank();

        assertEq(TUSD8.balanceOf(payee), 12_500_000);
        assertEq(TUSD8.balanceOf(address(pilot)), 7_500_000);
        assertEq(uint8(pilot.requestOf(id).status), uint8(PayPilot.Status.Settled));
        assertEq(pilot.accounted(), 7_500_000);
    }
}
