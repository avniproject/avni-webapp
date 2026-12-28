import { readableCode } from "../../common/utils/readableCode";
import { listOf } from "./noticeOptions";

// "The notice will say": the sentences a notice will print, worked out here from the texts GET …/options sends. The
// rules are avni-server's NoticeDocumentComposer's and must stay the same as it. The one difference: where the
// server refuses to publish because something is not filled in, this shows words in square brackets in its place.
//
// A value is {text, missing}. A sentence is a list of pieces, {text} as written or {text, blank, missing} for a
// filled blank, so the page can mark what a choice filled in.
const BLANK = /\{\{([^{}]*)\}\}/g;
export const CONDITIONS_BLANK = "{{conditions}}";

const STAND_INS = {
  org: "your organisation's public name",
  staff: "what field staff are called",
  channels: "how people can contact you",
  effect: "what happens when someone withdraws",
  retentionPeriod: "how long information is kept",
  replyDays: "how many days you take to reply",
  conditions: "the conditions and topics",
  dataItems: "the data items",
  forms: "the applicable forms",
};

const isBlank = (text) => typeof text !== "string" || text.trim() === "";
const filled = (text) => ({ text, missing: false });
const standIn = (words) => ({ text: `[${words}]`, missing: true });
const standInFor = (blank) => standIn(STAND_INS[blank] || readableCode(blank).toLowerCase());

const fill = (template, values) => {
  const pieces = [];
  let from = 0;
  for (const match of template.matchAll(BLANK)) {
    if (match.index > from) pieces.push({ text: template.slice(from, match.index) });
    pieces.push({ ...(values[match[1]] || standInFor(match[1])), blank: match[1] });
    from = match.index + match[0].length;
  }
  if (from < template.length) pieces.push({ text: template.slice(from) });
  return pieces;
};

export const textOf = (pieces) => pieces.map((piece) => piece.text).join("");
export const hasMissing = (pieces) => pieces.some((piece) => piece.missing);
const filledText = (template, values) => {
  const pieces = fill(template, values);
  return { text: textOf(pieces), missing: hasMissing(pieces) };
};

const wordingOf = (options) => (options && options.wording) || {};

// "A, B, C": every item applies.
const joinList = (parts, options) => ({
  text: parts.map((part) => part.text).join(wordingOf(options).separator || ", "),
  missing: parts.some((part) => part.missing),
});

// "A", "A or B", "A, B or C", with the set's own words for the last two.
const joinLast = (template, parts, options) => {
  if (parts.length < 2 || isBlank(template)) return joinList(parts, options);
  const first = joinList(parts.slice(0, -1), options);
  const last = parts[parts.length - 1];
  return { text: filledText(template, { first, last }).text, missing: first.missing || last.missing };
};

const optionFor = (options, list, code) => listOf(options, list).find((option) => option.code === code);
const labelled = (options, list, code) => {
  const option = optionFor(options, list, code);
  return option && !isBlank(option.label) ? filled(option.label) : standIn(readableCode(code));
};

export const alwaysOnChannels = (options) =>
  listOf(options, "withdrawalChannels")
    .filter((channel) => channel.alwaysOn === true)
    .map((channel) => channel.code);

// The chosen channels with any always-on one they lack put first; the page shows, saves and previews these.
export const withAlwaysOn = (options, chosen) => {
  const codes = chosen || [];
  return [...alwaysOnChannels(options).filter((code) => !codes.includes(code)), ...codes];
};

// The values every sentence of the notice can use.
export const noticeValues = (notice, options, contact) => {
  const values = {};
  const put = (blank, text) => {
    if (!isBlank(text)) values[blank] = filled(text.trim());
  };
  put("org", contact && contact.publicName);
  put("staff", contact && contact.staffTerm);
  if (notice.retentionCount != null) values.retentionPeriod = filled(String(notice.retentionCount));
  if (notice.replyDays != null) values.replyDays = filled(String(notice.replyDays));

  const phrases = withAlwaysOn(options, notice.withdrawalChannels).map((code) => {
    const channel = optionFor(options, "withdrawalChannels", code);
    return channel && !isBlank(channel.phrase) ? filledText(channel.phrase, values) : labelled(options, "withdrawalChannels", code);
  });
  if (phrases.length > 0) values.channels = joinLast(wordingOf(options).joinOr, phrases, options);

  const effect = optionFor(options, "withdrawalEffects", notice.withdrawalEffect);
  const effectText = effect && (isBlank(effect.phrase) ? effect.label : effect.phrase);
  if (!isBlank(effectText)) values.effect = filledText(effectText, values);
  return values;
};

const purposeValues = (purpose, options, orgDataItems, values) => {
  const items = [
    ...(purpose.dataItemCodes || []).map((code) => labelled(options, "dataItems", code)),
    ...(purpose.orgDataItemUuids || []).map((uuid) => {
      const item = (orgDataItems || []).find((candidate) => candidate.uuid === uuid);
      return item ? filled(item.name) : standIn("a data item that is no longer available");
    }),
  ];
  return items.length > 0 ? { ...values, dataItems: joinList(items, options) } : values;
};

const categorySentence = (options, code) => {
  const category = optionFor(options, "categories", code);
  return category && !isBlank(category.sentence) ? category.sentence : "";
};

export const categoryUsesConditions = (options, code) => categorySentence(options, code).includes(CONDITIONS_BLANK);

const conditionsOf = (purpose, options, values) => {
  const codes = purpose.conditionCodes || [];
  const { conditionsFallback, joinAnd, joinOr } = wordingOf(options);
  if (codes.length === 0) return isBlank(conditionsFallback) ? undefined : filledText(conditionsFallback, values);
  const category = optionFor(options, "categories", purpose.categoryCode);
  return joinLast(
    category && category.conditionsJoin === "and" ? joinAnd : joinOr,
    codes.map((code) => labelled(options, "conditions", code)),
    options,
  );
};

export const conditionsSentence = (purpose, options, orgDataItems, values) =>
  fill(categorySentence(options, purpose.categoryCode), {
    ...purposeValues(purpose, options, orgDataItems, values),
    conditions: conditionsOf(purpose, options, values),
  });

export const methodSentence = (code, purpose, options, orgDataItems, values) => {
  const method = optionFor(options, "collectionMethods", code);
  if (!method || isBlank(method.sentence)) return [standIn(`no sentence for ${readableCode(code)}`)];
  return fill(method.sentence, purposeValues(purpose, options, orgDataItems, values));
};

export const withdrawalSentence = (options, values) => {
  const { withdrawal } = wordingOf(options);
  return isBlank(withdrawal) ? [] : fill(withdrawal, values);
};

// A published notice's own sentences, from the English text stored when it was published. Nothing is worked out again:
// the DPDP Contact may have changed since. The stored text is sections without codes, in the order avni-server's
// NoticeDocumentComposer writes them: the opening, the purposes' heading, one section per purpose, then recipients,
// retention, withdrawal, rights, complaints, contact and the version line. A purpose's paragraphs are its category's
// sentence, its detail if any, its data items, then a sentence per method. If anything differs from that, the answer
// is undefined and the page shows nothing, rather than a sentence under the wrong choice.
const BEFORE_PURPOSES = 2;
const AFTER_PURPOSES = 7;
const WITHDRAWAL_AFTER_PURPOSES = 2;

export const publishedSentences = (notice, published) => {
  if (!published || !published.documents || published.uuid !== notice.publishedNoticeUuid) return undefined;
  const { sections } = published.documents.en || {};
  const purposes = notice.purposes || [];
  if (!Array.isArray(sections) || sections.length !== BEFORE_PURPOSES + purposes.length + AFTER_PURPOSES) return undefined;
  const asWritten = (text) => [{ text }];

  const byPurpose = {};
  for (const [index, purpose] of purposes.entries()) {
    const { heading, paragraphs } = sections[BEFORE_PURPOSES + index];
    const beforeMethods = isBlank(purpose.detail) ? 2 : 3;
    const methods = purpose.collectionMethodCodes || [];
    if (heading !== purpose.name || paragraphs.length !== beforeMethods + methods.length) return undefined;
    if (!isBlank(purpose.detail) && paragraphs[1] !== purpose.detail) return undefined;
    byPurpose[purpose.uuid] = {
      conditions: [asWritten(paragraphs[0])],
      methods: paragraphs.slice(beforeMethods).map(asWritten),
    };
  }
  const withdrawal = sections[BEFORE_PURPOSES + purposes.length + WITHDRAWAL_AFTER_PURPOSES].paragraphs;
  if (withdrawal.length !== 1) return undefined;
  return { purposes: byPurpose, channels: withdrawal.map(asWritten) };
};
