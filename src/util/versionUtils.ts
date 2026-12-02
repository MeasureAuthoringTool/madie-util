export const VERSION_LOWER_ERROR =
  "New version # must be lower than the intended final version number";
export const VERSION_REQUIRED_ERROR = "New version # is required.";
export const VERSION_FORMAT_ERROR = "New version must be in the format #.#.###";

export const VERSION_FORMAT = /^\d+\.\d+\.\d{3}$/;

export const compareVersions = (a: string = "", b: string = ""): number => {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
};

export const getLatestVersion = <T extends { version?: string }>(
  items: T[]
): T | null =>
  (items ?? []).reduce(
    (latest: T | null, item: T) =>
      !latest || compareVersions(item?.version, latest?.version) > 0
        ? item
        : latest,
    null
  );

export const validateNewVersion = <T extends { id?: string; version?: string }>(
  value: string,
  selected: T | null | undefined,
  setVersions: T[],
  duplicateError: string
): string => {
  if (!value) {
    return VERSION_REQUIRED_ERROR;
  }
  if (!selected || !VERSION_FORMAT.test(value)) {
    return VERSION_FORMAT_ERROR;
  }
  if (compareVersions(value, selected.version) >= 0) {
    return VERSION_LOWER_ERROR;
  }
  const hasDuplicate = (setVersions ?? []).some(
    (item) => item?.id !== selected.id && item?.version === value
  );
  if (hasDuplicate) {
    return duplicateError;
  }

  return "";
};

export const NEW_DRAFT_VERSION_REQUIRED_ERROR =
  "New Draft Version # is required.";
export const NEW_DRAFT_VERSION_FORMAT_ERROR =
  "New Draft Version # must be in the format #.#.###";
export const NEW_DRAFT_VERSION_LOWER_ERROR =
  "New Draft Version # must be lower than existing version number";

export const INTENDED_FINAL_VERSION_REQUIRED_ERROR =
  "Intended Final Version # is required.";
export const INTENDED_FINAL_VERSION_FORMAT_ERROR =
  "Intended Final Version # must be in the format #.#.###";
export const NEW_DRAFT_LOWER_THAN_INTENDED_FINAL_ERROR =
  "New Draft Version # must be lower than the Intended Final Version #";

/*
 * The selected entity's own record is excluded: its version is the one being
 * vacated by the change, so it is never a conflict for either field.
 */
export const isVersionAlreadyUsed = <
  T extends { id?: string; version?: string }
>(
  value: string,
  selected: T | null | undefined,
  setVersions: T[]
): boolean =>
  (setVersions ?? []).some(
    (item) => item?.id !== selected?.id && item?.version === value
  );

export const validateNewDraftVersion = <
  T extends { id?: string; version?: string }
>(
  value: string,
  selected: T | null | undefined,
  setVersions: T[],
  duplicateError: string
): string => {
  if (!value) {
    return NEW_DRAFT_VERSION_REQUIRED_ERROR;
  }
  if (!selected || !VERSION_FORMAT.test(value)) {
    return NEW_DRAFT_VERSION_FORMAT_ERROR;
  }
  if (compareVersions(value, selected.version) >= 0) {
    return NEW_DRAFT_VERSION_LOWER_ERROR;
  }
  if (isVersionAlreadyUsed(value, selected, setVersions)) {
    return duplicateError;
  }
  return "";
};

export const validateIntendedFinalVersion = <
  T extends { id?: string; version?: string }
>(
  value: string,
  newDraftVersion: string,
  selected: T | null | undefined,
  setVersions: T[],
  duplicateError: string
): string => {
  if (!value) {
    return INTENDED_FINAL_VERSION_REQUIRED_ERROR;
  }
  if (!VERSION_FORMAT.test(value)) {
    return INTENDED_FINAL_VERSION_FORMAT_ERROR;
  }
  if (isVersionAlreadyUsed(value, selected, setVersions)) {
    return duplicateError;
  }
  if (
    VERSION_FORMAT.test(newDraftVersion ?? "") &&
    compareVersions(newDraftVersion, value) >= 0
  ) {
    return NEW_DRAFT_LOWER_THAN_INTENDED_FINAL_ERROR;
  }
  return "";
};
