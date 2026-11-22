import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

/** Never replace an existing payout artifact. An interrupted export can only
 * fill in missing files when every existing file matches the same calculation. */
export async function writeCampaignExport(
  directory: string,
  basename: string,
  json: string,
  csv: string,
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(basename))
    throw Error("Invalid campaign export filename");
  const digest = createHash("sha256").update(json).digest("hex");
  const files = [
    [".json", json],
    [".csv", csv],
    [".sha256", digest + "\n"],
  ] as const;
  await mkdir(directory, { recursive: true });
  const missing: (typeof files)[number][] = [];
  for (const file of files) {
    try {
      if (
        (await readFile(path.join(directory, basename + file[0]), "utf8")) !==
        file[1]
      )
        throw Error(
          "Existing reward export differs; do not overwrite a payout record",
        );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      missing.push(file);
    }
  }
  for (const [suffix, content] of missing) {
    try {
      await writeFile(path.join(directory, basename + suffix), content, {
        flag: "wx",
      });
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "EEXIST" ||
        (await readFile(path.join(directory, basename + suffix), "utf8")) !==
          content
      )
        throw error;
    }
  }
  return { digest, created: missing.length };
}
