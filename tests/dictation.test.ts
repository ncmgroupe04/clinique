import { describe, expect, it } from "vitest";
import { formatDictatedItem, normalizeSpokenPunctuation, splitDictatedItems } from "@/lib/dictation";

describe("ponctuation dictée", () => {
  it("reconstruit la virgule prononcée", () => {
    expect(normalizeSpokenPunctuation("NFS virgule glycémie")).toBe("NFS , glycémie");
    expect(normalizeSpokenPunctuation("NFS point virgule glycémie")).toBe("NFS ; glycémie");
    expect(normalizeSpokenPunctuation("NFS point-virgule glycémie")).toBe("NFS ; glycémie");
  });

  it("découpe « NFS virgule glycémie virgule radio thorax » en trois lignes", () => {
    expect(splitDictatedItems("NFS virgule glycémie virgule radio thorax")).toEqual([
      "NFS",
      "Glycémie",
      "Radio thorax",
    ]);
  });

  it("accepte la ponctuation réelle, les virgules et les retours à la ligne", () => {
    expect(splitDictatedItems("NFS, glycémie; radio thorax\néchographie")).toEqual([
      "NFS",
      "Glycémie",
      "Radio thorax",
      "Échographie",
    ]);
  });

  it("met les sigles en capitales sans toucher aux mots courants", () => {
    expect(formatDictatedItem("nfs")).toBe("NFS");
    expect(formatDictatedItem("ecg")).toBe("ECG");
    expect(formatDictatedItem("radio du thorax")).toBe("Radio du thorax");
  });
});
