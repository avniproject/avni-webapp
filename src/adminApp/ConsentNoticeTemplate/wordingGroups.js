import { localeChoices } from "common/constants";
import { readableCode } from "../../common/utils/readableCode";

// How the template editor lays out a set's wording: each option of a list with its name and its sentences together,
// then the text that is the same in every notice, then the names options are grouped under. Which texts a release
// needs comes from avni-server's NoticeText and NoticeWordingCheck; the server has the last word.
export const LOCALE_NAMES = Object.fromEntries(localeChoices.map(({ id, name }) => [id, name]));

// The blanks avni-server can fill in each kind of text (NoticeText.Blanks).
const CHANNEL = ["org", "staff", "retentionPeriod", "replyDays"];
const EFFECT = [...CHANNEL, "channels"];
const NOTICE = [...EFFECT, "effect"];
const PURPOSE = [...NOTICE, "forms", "dataItems"];
const CATEGORY = [...PURPOSE, "conditions"];
const RECIPIENT = [...NOTICE, "recipientNames", "recipientPurposes"];
const JOIN = ["first", "last"];
const NONE = [];
const FIXED_BLANKS = {
  "notice.information": PURPOSE,
  "notice.version": [...NOTICE, "label"],
  "list.join.or": JOIN,
  "list.join.and": JOIN,
  "list.separator": NONE,
};
const fixedBlanks = (key) => (/(^|\.)heading(\.|$)/.test(key) ? NONE : FIXED_BLANKS[key] || NOTICE);

// texts: the other keys each option has, {prefix}.{code}, beside its name {id}.{code}.
const LISTS = [
  {
    id: "categories",
    title: "Purpose categories",
    help: "Each purpose has one. Its sentence is printed in the notice.",
    texts: [{ prefix: "categorySentence", blanks: CATEGORY, what: "Sentence" }],
  },
  {
    id: "conditions",
    title: "Conditions and topics",
    help: "These fill the {{conditions}} blank in a category's sentence.",
  },
  {
    id: "collectionMethods",
    title: "Collection methods",
    help: "Each one picked adds its sentence to the notice.",
    texts: [{ prefix: "collectionMethodSentence", blanks: PURPOSE, what: "Sentence" }],
    groupNames: "collectionMethodGroup",
  },
  {
    id: "internalTags",
    title: "Internal tags",
    help: "For the organisation's records only. Not shown in the notice.",
    groupNames: "internalTagGroup",
  },
  {
    id: "dataItems",
    title: "Data items",
    help: "These fill the {{dataItems}} blank, which lists the information collected.",
    groupNames: "dataItemGroup",
  },
  {
    id: "recipientTypes",
    title: "Recipients",
    help: "Each recipient of a notice adds the sentence for its type.",
    texts: [{ prefix: "recipientSentence", blanks: RECIPIENT, what: "Sentence" }],
  },
  {
    id: "retentionTriggers",
    title: "Retention start",
    help: "When the time information is kept starts. The notice prints one sentence, for the start and the time unit chosen.",
    texts: [{ prefix: "retentionSentence", blanks: NOTICE, what: "Sentence", per: "retentionUnits" }],
  },
  {
    id: "retentionUnits",
    title: "Time units",
    help: "The unit chosen picks which retention sentence is printed. Its name is not shown in the notice.",
  },
  {
    id: "withdrawalChannels",
    title: "Withdrawal channels",
    help: 'The words in the sentence fill the {{channels}} blank. The notice page calls these "Contact channels".',
    texts: [{ prefix: "withdrawalChannelPhrase", blanks: CHANNEL, what: "Words in the sentence" }],
  },
  {
    id: "withdrawalEffects",
    title: "Withdrawal effect",
    help: "The words in the sentence fill the {{effect}} blank. Without them, the name is used.",
    nameBlanks: EFFECT,
    texts: [{ prefix: "withdrawalEffectPhrase", blanks: EFFECT, what: "Words in the sentence", optional: true }],
  },
  {
    id: "domainSamples",
    title: "Domain samples",
    help: "Ready-made starting points for a new notice. Not shown in the notice.",
  },
];
const RIGHTS = {
  id: "rights",
  title: "Rights",
  help: "Not shown in the notice, but a release needs every text here, with no {{blanks}} in it.",
};

const FIXED = [
  {
    id: "notice",
    title: "Notice wording",
    help: "The same in every notice.",
    keys: [
      "notice.opening",
      "notice.heading.purposes",
      "notice.heading.recipients",
      "notice.recipients.intro",
      "notice.heading.retention",
      "notice.heading.withdrawal",
      "notice.withdrawal",
      "notice.heading.rights",
      "notice.rights",
      "notice.heading.complaints",
      "notice.complaints",
      "notice.heading.contact",
      "notice.information",
      "notice.conditionsFallback",
      "notice.version",
    ],
  },
  {
    id: "heading",
    title: "Headings",
    help: "The headings a notice can open with.",
    keys: [],
  },
  {
    id: "withdrawalNotice",
    title: "Withdrawal notice",
    help: "What a person is told when they withdraw consent.",
    keys: [
      "withdrawalNotice.heading",
      "withdrawalNotice.stops",
      "withdrawalNotice.notAffected",
      "withdrawalNotice.consentAgain",
      "withdrawalNotice.complaints",
    ],
  },
  {
    id: "list",
    title: "Lists",
    help: "How several items are joined into one sentence.",
    keys: ["list.join.or", "list.join.and", "list.separator"],
  },
];

const GROUP_NAMES_HELP = "Headings in the notice page's menus. Not shown in the notice.";
const GROUP_NAMES = [
  { id: "collectionMethodGroup", title: "Collection method groups", list: "collectionMethods" },
  { id: "internalTagGroup", title: "Internal tag groups", list: "internalTags" },
  { id: "dataItemGroup", title: "Data item groups", list: "dataItems" },
];

const prefixOf = (key) => (key.includes(".") ? key.slice(0, key.indexOf(".")) : "");
const afterPrefix = (key) => key.slice(key.indexOf(".") + 1);
const unique = (items) => [...new Set(items)];
const codesOf = (structure, list) => {
  const codes = structure && structure[list];
  return codes && typeof codes === "object" ? codes : {};
};
const groupsInUse = (structure, list) =>
  unique(
    Object.values(codesOf(structure, list))
      .map((attributes) => attributes && attributes.group)
      .filter(Boolean),
  );

// A separator may be only spaces; anything else may not.
const isPresent = (key, text) => typeof text === "string" && (key === "list.separator" ? text !== "" : text.trim() !== "");

// Whether a language still needs this text before a release.
export const isMissing = (row, content) => !row.optional && !isPresent(row.key, content[row.key]);

// The option a key belongs to, and for a text that has one per other option, that one: LAST_VISIT and YEARS.
const optionOf = (key, text) => {
  const rest = afterPrefix(key);
  if (!text.per || !rest.includes(".")) return { code: rest };
  return { code: rest.slice(0, rest.lastIndexOf(".")), per: rest.slice(rest.lastIndexOf(".") + 1) };
};

const listGroup = (list, structure, keys, inAnyLanguage, english) => {
  const attributes = codesOf(structure, list.id);
  const texts = list.texts || [];
  const byCode = {};
  Object.keys(attributes).forEach((code) => (byCode[code] = []));
  // Every key already in a language, then the ones each option should have.
  const add = (code, key, what, blanks = list.nameBlanks || NONE, optional = false) => {
    byCode[code] = byCode[code] || [];
    if (!byCode[code].some((row) => row.key === key))
      byCode[code].push({ key, what, blanks, optional: optional && !inAnyLanguage.has(key) });
  };
  Object.keys(attributes).forEach((code) => {
    add(code, `${list.id}.${code}`, "Name");
    texts.forEach(({ prefix, what, per, blanks, optional }) => {
      if (!per) add(code, `${prefix}.${code}`, what, blanks, optional);
      else
        Object.keys(codesOf(structure, per)).forEach((other) =>
          add(code, `${prefix}.${code}.${other}`, `${what} for ${readableCode(other).toLowerCase()}`, blanks),
        );
    });
  });
  keys.forEach((key) => {
    if (prefixOf(key) === list.id) add(afterPrefix(key), key, "Name");
    const text = texts.find(({ prefix }) => prefix === prefixOf(key));
    if (!text) return;
    const { code, per } = optionOf(key, text);
    add(code, key, per ? `${text.what} for ${readableCode(per).toLowerCase()}` : text.what, text.blanks);
  });

  const parts = [];
  Object.entries(byCode).forEach(([code, texts]) => {
    const { group, deprecatedIn } = attributes[code] || {};
    const groupKey = `${list.groupNames}.${group}`;
    const heading = !list.groupNames ? undefined : group ? english[groupKey] || readableCode(group) : "No group";
    let part = parts.find((candidate) => candidate.heading === heading);
    if (!part) {
      part = { heading, rows: [] };
      parts.push(part);
    }
    // The English name reads better than the code (SMS, not Sms); an option without one yet has only its code.
    const name = english[`${list.id}.${code}`];
    const item = `${isPresent("", name) ? name : readableCode(code)}${deprecatedIn ? " (retired)" : ""}`;
    texts.forEach((row, index) => part.rows.push({ ...row, item, first: index === 0 }));
  });
  return { id: list.id, title: list.title, help: list.help, options: Object.keys(byCode).length, parts };
};

// A key with no blanks list is one no notice is written from.
const plainName = (key) => {
  const [, about] = /^notice\.heading\.(.+)$/.exec(key) || [];
  return about ? `${readableCode(about)} heading` : readableCode(prefixOf(key) === "" ? key : afterPrefix(key));
};
const plainGroup = ({ id, title, help }, keys, blanksOf = () => undefined) => ({
  id,
  title,
  help,
  options: keys.length,
  parts: [
    {
      rows: keys.map((key) => {
        const blanks = blanksOf(key);
        return {
          key,
          item: plainName(key),
          first: true,
          optional: false,
          blanks,
          what: blanks ? undefined : "Not used in the notice",
        };
      }),
    },
  ],
});

const rowsOf = (group) => group.parts.flatMap((part) => part.rows);

// The rights list is read by nothing, but a release refuses a gap in it, so it is shown until it has none.
const hasGap = (group, languages) =>
  rowsOf(group).some((row) => languages.some(({ content }) => isMissing(row, content || {}) || /\{\{|}}/.test((content || {})[row.key])));

// [{id, title, groups: [{id, title, help, options, parts: [{heading, rows: [{key, item, what, first, optional, blanks}]}]}]}].
// Every key in any language is in exactly one row, except the rights texts while they are complete.
export const wordingSections = (structure, languages) => {
  const english = (languages.find(({ locale }) => locale === "en") || {}).content || {};
  const keys = unique([english, ...languages.map(({ content }) => content || {})].flatMap(Object.keys));
  const inAnyLanguage = new Set(keys);
  const list = (definition) => listGroup(definition, structure, keys, inAnyLanguage, english);
  const rights = list(RIGHTS);
  const options = LISTS.map(list);
  if (hasGap(rights, languages)) options.push(rights);

  const ownPrefixes = new Set([
    ...[...LISTS, RIGHTS].flatMap(({ id, texts = [] }) => [id, ...texts.map(({ prefix }) => prefix)]),
    ...FIXED.map(({ id }) => id),
    ...GROUP_NAMES.map(({ id }) => id),
  ]);
  const under = (prefix) => keys.filter((key) => prefixOf(key) === prefix);
  const unknown = unique(keys.map(prefixOf).filter((prefix) => !ownPrefixes.has(prefix)));
  const fixed = [
    ...FIXED.map((definition) =>
      plainGroup(definition, unique([...definition.keys, ...under(definition.id)]), (key) =>
        definition.keys.includes(key) || key === "notice.law" || definition.id === "heading" ? fixedBlanks(key) : undefined,
      ),
    ),
    ...unknown.map((prefix) =>
      plainGroup(
        { id: prefix, title: prefix === "" ? "Other wording" : readableCode(prefix), help: "Avni doesn't use these texts in the notice." },
        under(prefix),
      ),
    ),
  ];
  const groupNames = GROUP_NAMES.map(({ list: of, ...definition }) =>
    plainGroup(
      { ...definition, help: GROUP_NAMES_HELP },
      unique([...groupsInUse(structure, of).map((group) => `${definition.id}.${group}`), ...under(definition.id)]),
      () => NONE,
    ),
  );
  return [
    { id: "options", title: "Options and their sentences", groups: options },
    { id: "fixed", title: "Fixed notice text", groups: fixed },
    { id: "groupNames", title: "Group names", groups: groupNames },
  ]
    .map((section) => ({ ...section, groups: section.groups.filter((group) => rowsOf(group).length > 0) }))
    .filter((section) => section.groups.length > 0);
};

// Where each blank gets its words, for the person writing a sentence that has it.
const FILLED_FROM = {
  org: "the organisation's public name, from the DPDP Contact",
  staff: "what field staff are called, from the DPDP Contact",
  conditions: "the conditions and topics picked for the purpose",
  dataItems: "the data items picked for the purpose",
  forms: "the forms the purpose applies to",
  recipientNames: "the names typed for the recipient",
  recipientPurposes: "the names of the purposes picked for the recipient",
  retentionPeriod: 'the number in "Keep for" on the notice page',
  replyDays: 'the number in "Days to reply" on the notice page',
  channels: "the contact channels ticked on the notice page",
  effect: "what happens when someone withdraws, as chosen on the notice page",
  label: "the notice's version label",
  first: "every item before the last one",
  last: "the last item",
};

const OTHER_KNOWN = ["type", "unit", "trigger"];

// blanks: the ones that can be filled in this text, or undefined for a text no notice is written from.
export const blankExplanations = (text, blanks) =>
  unique([...String(text || "").matchAll(/\{\{([^{}]*)}}/g)].map((match) => match[1]))
    .map((name) => {
      const known = name in FILLED_FROM || OTHER_KNOWN.includes(name);
      if (known && !blanks) return undefined;
      const from = !known
        ? "nothing. Avni doesn't know this blank, so the set can't be released"
        : blanks.includes(name)
          ? FILLED_FROM[name]
          : "nothing. This blank can't be filled in this text, so the set can't be released";
      return { blank: `{{${name}}}`, from };
    })
    .filter(Boolean);

const placeOf = (key) => {
  const prefix = prefixOf(key);
  const known =
    [...LISTS, RIGHTS].find(({ id, texts = [] }) => id === prefix || texts.some((text) => text.prefix === prefix)) ||
    [...FIXED, ...GROUP_NAMES].find(({ id }) => id === prefix);
  return `${known ? known.title : "Other wording"}, ${readableCode(prefix === "" ? key : afterPrefix(key))} (${key})`;
};
const capitalised = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// A refusal that lists problems ("Consent template set X can't be released: a; b; and 3 more") taken apart, so each
// problem is on its own line under its language. Undefined for any other message, which is shown as it is.
export const refusalParts = (message) => {
  const found = /^(?:Consent template set )?(.+? can't be (?:released|saved)): (.+)$/s.exec(message || "");
  if (!found) return undefined;
  const groups = [];
  let more;
  found[2].split("; ").forEach((problem) => {
    if (/^and \d+ more$/.test(problem)) {
      more = `${capitalised(problem)}.`;
      return;
    }
    const [, locale, rest] = /^([a-z]{2}(?:_[A-Z]{2})?) (.+)$/s.exec(problem) || [];
    const title = (locale && LOCALE_NAMES[locale]) || "";
    const missing = title && /^has no wording for (\S+)$/.exec(rest);
    const item = missing ? `No text for ${placeOf(missing[1])}` : title ? capitalised(rest) : problem;
    let group = groups.find((candidate) => candidate.title === title);
    if (!group) {
      group = { title, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  });
  return { lead: `${found[1]}. Fix these first:`, groups, more };
};
