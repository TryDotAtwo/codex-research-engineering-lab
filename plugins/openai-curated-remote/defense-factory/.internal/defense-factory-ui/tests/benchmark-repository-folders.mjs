// Feed the tracked inventory with: og git ls-files --cached -z | node <this file>
import fs from "node:fs";

const nodes = new Map([["", { path: "", files: 0, children: [], entries: 0 }]]);
let files = 0;
for (const file of fs.readFileSync(0, "utf8").split("\0")) {
  if (!file) continue;
  files++;
  let parent = nodes.get("");
  let path = "";
  for (const part of file.split("/").slice(0, -1)) {
    path = path ? `${path}/${part}` : part;
    let node = nodes.get(path);
    if (!node) {
      node = { path, files: 0, children: [], entries: 0 };
      nodes.set(path, node);
      parent.children.push(node);
    }
    parent = node;
  }
  parent.files++;
}
for (const node of [...nodes.values()].reverse()) {
  node.entries =
    node.files +
    node.children.length +
    node.children.reduce((n, child) => n + child.entries, 0);
}
function descendants(node) {
  const paths = [],
    queue = [...node.children];
  while (queue.length) {
    const child = queue.pop();
    paths.push(child.path);
    queue.push(...child.children);
  }
  return paths.sort();
}
function pageCount(paths) {
  let count = 1,
    bytes = 0,
    entries = 0;
  for (const path of paths) {
    const size =
      JSON.stringify(path).replace(/[\u007f-\uffff]/g, "\\u0000").length + 80;
    if (entries && (entries === 10_000 || bytes + size > 500_000)) {
      count++;
      entries = 0;
      bytes = 0;
    }
    entries++;
    bytes += size;
  }
  return count;
}
// Compare the rejected global index approach. This is optimistic: it ignores
// GitHub's 7 MB recursive-response limit and assumes every listing is cached.
const queue = [nodes.get("")];
let partitions = 0,
  pages = 0;
while (queue.length) {
  const node = queue.pop();
  partitions++;
  let paths;
  if (node.entries > 100_000) {
    paths = node.children.map((child) => child.path).sort();
    queue.push(...node.children);
  } else paths = descendants(node);
  pages += pageCount(paths);
}
const describe = (node) => ({
  path: node.path || ".",
  children: node.files + node.children.length,
  folders: node.children.length,
});
console.log(
  JSON.stringify(
    {
      files,
      directories: nodes.size - 1,
      selectedDirectories: ["", "api", "api/sonata", "lib", "project"].map(
        (path) => describe(nodes.get(path)),
      ),
      widestDirectories: [...nodes.values()]
        .sort(
          (a, b) => b.files + b.children.length - a.files - a.children.length,
        )
        .slice(0, 3)
        .map(describe),
      globalIndexLowerBound: {
        partitions,
        pages,
        authorizationReads: pages * 2,
      },
    },
    null,
    2,
  ),
);
