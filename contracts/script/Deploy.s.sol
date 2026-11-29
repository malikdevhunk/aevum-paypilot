// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {IERC20Minimal} from "../src/IERC20Minimal.sol";
import {PayeeDirectory} from "../src/PayeeDirectory.sol";
import {PayPilot} from "../src/PayPilot.sol";
import {TestUSD8} from "../src/mocks/TestUSD8.sol";

/// @notice Deploys PayeeDirectory and PayPilot.
/// @dev Chain 44005 uses the real tUSD8. Chain 31337 deploys TestUSD8 for a local anvil.
///      Every other chain id is refused, including Origin 44001 and the old testnet 44003.
///      Send legacy transactions (`--legacy`). Do not pass a private key on a shared shell
///      history; use a Foundry keystore or an environment variable that is not echoed.
contract DeployPayPilot is Script {
    address constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;
    uint256 constant AEVUM = 44005;
    uint256 constant ANVIL = 31337;

    function run() external returns (PayeeDirectory directory, PayPilot pilot, address token) {
        require(block.chainid == AEVUM || block.chainid == ANVIL, "refusing chain: Aevum testnet is 44005");

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();

        if (block.chainid == AEVUM) {
            require(AEVUM_TUSD8.code.length > 0, "tUSD8 missing at the known address");
            token = AEVUM_TUSD8;
        } else {
            TestUSD8 mock = new TestUSD8();
            mock.mint(deployer, 1_000e6);
            token = address(mock);
        }

        directory = new PayeeDirectory();
        pilot = new PayPilot(IERC20Minimal(token), directory);
        vm.stopBroadcast();

        console.log("chainId       ", block.chainid);
        console.log("deployer      ", deployer);
        console.log("token         ", token);
        console.log("PayeeDirectory", address(directory));
        console.log("PayPilot      ", address(pilot));
    }
}
