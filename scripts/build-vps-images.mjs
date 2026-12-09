import { spawnSync } from "node:child_process";

const prefix = process.env.UPE_IMAGE_PREFIX || "upe-conecta";
const tag = process.env.UPE_IMAGE_TAG || "latest";
const images = [
  ["app", "Dockerfile"],
  ["web", "docker/web.Dockerfile"],
  ["presentation", "docker/presentation.Dockerfile"],
];

for (const [name, dockerfile] of images) {
  const args = ["build", "-f", dockerfile, "-t", `${prefix}/${name}:${tag}`, "."];
  const result = spawnSync("docker", args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log(`Imagens prontas com a tag ${prefix}/*:${tag}.`);
