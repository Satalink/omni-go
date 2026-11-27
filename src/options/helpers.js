export const appendPrefixToKeyword = (groups, groupName, keyword) => {
  const group = groups.find(obj => obj.name === groupName);
  if (group && group.prefix) {
    return `${group.prefix}${keyword}`;
  }
  return keyword;
};

export const isValidURL = string => {
  try {
    const url = new URL(string);
    return ["http:", "https:", "chrome:", "chrome-extension:"].includes(url.protocol)
      ? !!url.hostname
      : url.protocol === "file:" && url.pathname.startsWith("/");
  } catch (error) {
    if (error instanceof TypeError) return false;
    throw error;
  }
};

export const sortShortcuts = (shortcuts) => {
  return shortcuts.sort(
    (a,b) => (a.group > b.group) ? 1 :
             (a.group === b.group) ? 
             ((a.keyname > b.keyname) ? 1 : -1) : -1
  );
};

export const sortGroups = (groups) => {
  return groups.sort(
     (a,b) => (a.name > b.name) ? 1 : -1
  );
};