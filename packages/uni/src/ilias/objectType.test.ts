import { describe, expect, it } from "vitest";
import { refIdOf } from "./objectType";

const I = "https://ovidius.uni-tuebingen.de";

describe("refIdOf", () => {
  it("takes the permalink or target first, else the last ref_id, as PHP does", () => {
    expect(refIdOf(`${I}/ilias.php?baseClass=ilObjTestGUI&cmdClass=ilTestScreenGUI&cmd=testScreen&ref_id=2000001&ref_id=2000041`)).toBe("2000041");
    expect(refIdOf(`${I}/ilias.php?baseClass=ilrepositorygui&ref_id=2000012&cmd=sendfile`)).toBe("2000012");
    expect(refIdOf(`${I}/goto.php/tst/2000041?ref_id=2000001`)).toBe("2000041");
    expect(refIdOf(`${I}/goto.php?target=frm_2000040&ref_id=2000001`)).toBe("2000040");
    expect(refIdOf(`${I}/ilias.php?baseClass=ilDashboardGUI`)).toBeNull();
  });
});
