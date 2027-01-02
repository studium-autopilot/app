import { describe, expect, it } from "vitest";
import { createCredentials, memorySecretStore, type SecretStore } from "./credentials";

/** What the versions 1.0.8 to 1.0.11 stored at a sign-in: the same two entries, the name trimmed. */
async function storedBefore(): Promise<SecretStore> {
  const store = memorySecretStore();
  await store.set("uni.username", "zxabc01");
  await store.set("uni.password", "first");
  return store;
}

describe("the stored password", () => {
  it("is read from the login an earlier version stored", async () => {
    const credentials = createCredentials(await storedBefore());
    expect(await credentials.userName()).toBe("zxabc01");
    expect(await credentials.password("zxabc01")).toBe("first");
    expect(await credentials.password(" zxabc01 ")).toBe("first");
  });

  it("is given for no other user name, nor after a sign-out", async () => {
    const credentials = createCredentials(await storedBefore());
    expect(await credentials.password("zxabc02")).toBeNull();
    expect(await credentials.password("")).toBeNull();
    await credentials.clear();
    expect(await credentials.password("zxabc01")).toBeNull();
    expect(await credentials.password("")).toBeNull();
  });

  it("is never the next account's while that one is stored, wherever the read falls", async () => {
    for (let after = 0; after < 8; after++) {
      const store = await storedBefore();
      const credentials = createCredentials({
        ...store,
        // Each read and write takes a turn, so the two below mix differently with each round.
        get: async (key) => (await Promise.resolve(), store.get(key)),
      });
      const saving = credentials.save("zxabc02", "second");
      for (let turn = 0; turn < after; turn++) await Promise.resolve();
      expect(["first", null], `after ${after} turns`).toContain(await credentials.password("zxabc01"));
      await saving;
      expect(await credentials.password("zxabc02")).toBe("second");
    }
  });

  it("is not the account's before, when the app ends while another one is stored", async () => {
    const store = await storedBefore();
    const ends: SecretStore = {
      ...store,
      set: async (key, value) => {
        if (key === "uni.password") throw new Error("the app ended");
        await store.set(key, value);
      },
    };
    await expect(createCredentials(ends).save("zxabc02", "second")).rejects.toThrow();
    expect(await createCredentials(store).password("zxabc02")).toBeNull();
  });

  it("stays when the same account's new password can't be stored", async () => {
    const store = await storedBefore();
    const full: SecretStore = {
      ...store,
      set: async (key, value) => {
        if (key === "uni.password") throw new Error("the Keychain refused");
        await store.set(key, value);
      },
    };
    await expect(createCredentials(full).save("zxabc01", "changed")).rejects.toThrow();
    expect(await createCredentials(store).password("zxabc01")).toBe("first");
  });
});
