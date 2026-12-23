import { describe, expect, test } from "bun:test";
import { resolveDatasetLink } from "./datasetLinks";

const installed = ["synthetic-mrnet"];
const registry = ["synthetic_mrnet", "mrnet", "mura", "fracatlas"];

describe("resolveDatasetLink", () => {
  test("an available installed dataset opens the installed tab", () => {
    expect(resolveDatasetLink("synthetic-mrnet", installed, registry)).toEqual({
      tab: "installed",
      installedId: "synthetic-mrnet",
      registryId: null,
      known: true,
    });
  });

  test("a dataset that is not installed opens its registry entry", () => {
    for (const id of ["mura", "mrnet", "fracatlas"]) {
      expect(resolveDatasetLink(id, installed, registry)).toEqual({
        tab: "registry",
        installedId: null,
        registryId: id,
        known: true,
      });
    }
  });

  test("an unknown or missing id is not a known link", () => {
    const expected = { tab: "installed", installedId: null, registryId: null, known: false };
    expect(resolveDatasetLink("bogus", installed, registry)).toEqual(expected);
    expect(resolveDatasetLink(null, installed, registry)).toEqual(expected);
    expect(resolveDatasetLink("", installed, registry)).toEqual(expected);
  });

  test("installed availability wins when an id is in both lists", () => {
    expect(resolveDatasetLink("synthetic_mrnet", ["synthetic_mrnet"], registry)).toEqual({
      tab: "installed",
      installedId: "synthetic_mrnet",
      registryId: null,
      known: true,
    });
  });
});
