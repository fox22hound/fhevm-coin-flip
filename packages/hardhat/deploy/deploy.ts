import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedFHECoinFlip = await deploy("FHECoinFlip", {
    from: deployer,
    log: true,
  });

  console.log(`FHECoinFlip contract: `, deployedFHECoinFlip.address);
};
export default func;
func.id = "deploy_FHECoinFlip"; // id required to prevent reexecution
func.tags = ["FHECoinFlip"];
