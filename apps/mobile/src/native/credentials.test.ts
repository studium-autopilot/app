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

  it("is never another account's while that one is stored, wherever the two meet", async () => {
    // The read stops before one of its steps and the other account is stored meanwhile; and the other way round.
    for (const stopped of ["read", "save"] as const)
      for (let step = 0; step < 4; step++)
        for (const [name, own] of [
          ["zxabc01", "first"],
          ["zxabc02", "second"],
        ] as const) {
          const store = await storedBefore();
          let steps = 0;
          let meanwhile = async () => {};
          const stopping = async () => void (steps++ === step && (await meanwhile()));
          const halting: SecretStore = {
            get: async (key) => (await stopping(), store.get(key)),
            set: async (key, value) => (await stopping(), store.set(key, value)),
            delete: async (key) => (await stopping(), store.delete(key)),
          };
          const [slow, quick] = [createCredentials(halting), createCredentials(store)];
          let read: string | null = null;
          if (stopped === "read") {
            meanwhile = () => quick.save("zxabc02", "second");
            read = await slow.password(name);
          } else {
            meanwhile = async () => void (read = await quick.password(name));
            await slow.save("zxabc02", "second");
          }
          expect([own, null], `${stopped} stopped at step ${step}, asked for ${name}`).toContain(read);
          if (steps > step) expect(await quick.password("zxabc02")).toBe("second");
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
