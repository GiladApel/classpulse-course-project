const OUR_TAG = /<(?=\s*\/?\s*(?:message|earlier|question|passage|homework|concepts|items)\b)/gi;

/** Text written by people, before it goes into a prompt: it cannot close the tag that marks it as data. Other "<" stay, since code needs them. */
export const asData = (text: string): string => text.replace(OUR_TAG, '‹');
