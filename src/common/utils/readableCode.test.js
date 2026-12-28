import { assert } from "chai";
import { readableCode } from "./readableCode";

describe("readableCode", () => {
  it("turns codes and key names into plain words", () => {
    assert.equal(readableCode("RISK_ASSESSMENT"), "Risk assessment");
    assert.equal(readableCode("withdrawalChannelPhrase"), "Withdrawal channel phrase");
    assert.equal(readableCode("LAST_VISIT.YEARS"), "Last visit years");
  });
});
