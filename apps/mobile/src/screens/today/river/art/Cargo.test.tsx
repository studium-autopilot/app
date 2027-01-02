import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-svg", () => ({ G: () => null, Path: () => null }));

import { stackOf, takesSeat, type Book } from "./Cargo";

const book = (i: number, done = false): Book => ({ key: `b${i}`, colour: "#4f8a2b", done });
const keys = (books: readonly Book[]) => stackOf(books).map(({ key }) => key);

describe("the books in the boat", () => {
  it("lie with the next one on top and the ones that are done at the bottom, five at most", () => {
    expect(keys([book(1), book(2), book(3, true)])).toEqual(["b3", "b2", "b1"]);
    expect(keys([1, 2, 3, 4, 5, 6, 7].map((i) => book(i)))).toEqual(["b5", "b4", "b3", "b2", "b1"]);
  });

  it("tell two of one module apart wherever they lie, and keep a lone one in its module's colour", () => {
    const covers = (books: readonly Book[]) => stackOf(books).map(({ colour }) => colour);
    const [first, second, third] = covers([book(1), book(2), book(3)]);
    expect(second).not.toBe(first);
    expect(third).toBe(first);
    const other = { ...book(3), colour: "#2f62c0" };
    expect(covers([book(1), book(2), other])[2]).not.toBe(covers([book(1), book(2), other])[1]);
    expect(covers([book(1), other])).toEqual([other.colour, book(1).colour]);
  });

  it("grow paler once they are done", () => {
    expect(stackOf([book(1, true)])[0]?.colour).not.toBe(book(1).colour);
  });
});

describe("the middle seat", () => {
  it("is a passenger's again when there is nothing left to learn", () => {
    expect([{ kind: "books", books: [book(1)] } as const, { kind: "cards" } as const].map(takesSeat)).toEqual([
      true,
      true,
    ]);
    expect([{ kind: "pennants", colours: [] } as const, { kind: "nothing" } as const].map(takesSeat)).toEqual([
      false,
      false,
    ]);
  });
});
