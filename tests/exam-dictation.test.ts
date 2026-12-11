import { describe, expect, it } from "vitest";
import { splitDictatedExams } from "@/lib/exam-dictation";

describe("dictée des examens", () => {
  it("découpe une phrase dictée sur la ponctuation", () => {
    expect(splitDictatedExams("NFS, glycémie; radio thorax.")).toEqual([
      "NFS",
      "Glycémie",
      "Radio thorax",
    ]);
  });

  it("met une majuscule et retire les doublons", () => {
    expect(splitDictatedExams("nfs, NFS, échographie abdominale")).toEqual([
      "NFS",
      "Échographie abdominale",
    ]);
  });

  it("ignore les segments trop courts ou vides", () => {
    expect(splitDictatedExams(" , ; . ")).toEqual([]);
    expect(splitDictatedExams("a, hémogramme")).toEqual(["Hémogramme"]);
  });
});
