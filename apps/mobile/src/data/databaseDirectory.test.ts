import { describe, expect, it } from "vitest";
import { databaseDirectory } from "./databaseDirectory";

describe("the databases' folders", () => {
  it("moves iOS's out of Documents, into Application Support", () => {
    const ios = "file:///var/mobile/Containers/Data/Application/ABC/Documents/SQLite";
    expect(databaseDirectory(ios, "SQLite")).toBe("file:///var/mobile/Containers/Data/Application/ABC/Library/Application Support/SQLite");
    expect(databaseDirectory(`${ios}/`, "Search")).toBe("file:///var/mobile/Containers/Data/Application/ABC/Library/Application Support/Search");
  });

  it("gives the search index a folder of its own on Android, never the main database's", () => {
    const android = "/data/user/0/de.studiumautopilot/files/SQLite";
    expect(databaseDirectory(android, "SQLite")).toBe(android);
    expect(databaseDirectory(android, "Search")).toBe("/data/user/0/de.studiumautopilot/files/Search");
    expect(databaseDirectory("/data/user/0/app/databases/", "Search")).toBe("/data/user/0/app/databases/Search");
    expect(databaseDirectory("/data/user/0/app/databases", "SQLite")).toBe("/data/user/0/app/databases");
  });
});
