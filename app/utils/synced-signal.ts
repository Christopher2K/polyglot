import type { StandardSchemaV1 } from "@standard-schema/spec";
import {
  type Accessor,
  type Signal,
  type SignalOptions,
  Storage,
  signal,
  untracked,
} from "nsh";
import {
  boolean,
  finite,
  hexColor,
  maxValue,
  minValue,
  number,
  picklist,
  pipe,
  string,
} from "valibot";

/** Converts a value to and from its stored text. */
export type SyncedSignalCodec<T> = {
  /** Parses stored text into an unvalidated value. */
  parse: (raw: string) => unknown;
  /** Writes a value as stored text. */
  serialize: (value: T) => string;
};

/** Options for a signal synced with NSH Storage. */
export type SyncedSignalOptions<T> = SignalOptions<T> & {
  /** Standard Schema validating stored values and writes. */
  schema?: StandardSchemaV1<unknown, T>;
  /** Converts the value to and from stored text; JSON by default. */
  codec?: SyncedSignalCodec<T>;
  /** Runs after a changed, accepted write. */
  onWrite?: (value: T) => void;
  /** Receives storage, serialization, and hydration failures. */
  onError?: (error: unknown) => void;
};

/** A storage-synced signal and whether hydration settled. */
export type SyncedSignal<T> = Signal<T> & {
  /** True after the stored value is read or abandoned. */
  hydrated: Accessor<boolean>;
};

/** A value rejected by its Standard Schema. */
export class SyncedSignalValidationError extends Error {
  /** Standard Schema issues. */
  readonly issues: readonly StandardSchemaV1.Issue[];

  constructor(issues: readonly StandardSchemaV1.Issue[]) {
    super(
      issues.map((issue) => issue.message).join("; ") ||
        "Value failed validation",
    );
    this.name = "SyncedSignalValidationError";
    this.issues = issues;
  }
}

/**
 * Signal hydrated from `Storage` and persisted after changed writes.
 * Invalid writes throw `SyncedSignalValidationError`.
 */
export function syncedSignal<T>(
  key: string,
  initial: T,
  options: SyncedSignalOptions<T> = {},
): SyncedSignal<T> {
  const state = signal(initial, { equals: options.equals });
  const hydrated = signal(false);
  const isEqual: (previous: T, next: T) => boolean =
    options.equals === false
      ? () => false
      : (options.equals ?? ((previous, next) => previous === next));
  const parse = options.codec?.parse ?? parseJson;
  const serialize = options.codec?.serialize ?? stringifyJson;
  const report = (error: unknown) => {
    try {
      options.onError?.(error);
    } catch {
      // Error reporting must not break synchronization.
    }
  };
  let settled = false;

  const validateSync = (value: unknown): T => {
    if (!options.schema) return value as T;
    const result = options.schema["~standard"].validate(value);
    if (isPromiseLike(result)) {
      throw new TypeError(
        "syncedSignal schemas must validate synchronously for writes",
      );
    }
    if (result.issues) {
      throw new SyncedSignalValidationError(result.issues);
    }
    return result.value;
  };

  const validateAsync = async (value: unknown): Promise<T> => {
    if (!options.schema) return value as T;
    const result = await options.schema["~standard"].validate(value);
    if (result.issues) {
      throw new SyncedSignalValidationError(result.issues);
    }
    return result.value;
  };

  const persist = (value: T) => {
    let raw: string;
    try {
      raw = serialize(value);
    } catch (error) {
      report(error);
      return;
    }
    void Storage.setItem(key, raw).catch(report);
  };

  const read = (() => state()) as SyncedSignal<T>;

  read.set = (value) => {
    const next = validateSync(value);
    const previous = untracked(state);
    if (isEqual(previous, next)) return;

    state.set(next);
    if (!settled) {
      settled = true;
      hydrated.set(true);
    }

    persist(next);
    options.onWrite?.(next);
  };

  read.update = (fn) => {
    read.set(fn(untracked(state)));
  };
  read.hydrated = hydrated;

  void (async () => {
    try {
      const raw = await Storage.getItem(key);
      if (settled || raw === null) return;
      const value = await validateAsync(parse(raw));
      if (!settled) {
        state.set(value);
      }
    } catch (error) {
      report(error);
    } finally {
      if (!settled) {
        settled = true;
        hydrated.set(true);
      }
    }
  })();

  return read;
}

/** Number constrained to a range by a Standard Schema. */
export const numberSignal = (
  key: string,
  fallback: number,
  min: number,
  max: number,
): SyncedSignal<number> =>
  syncedSignal<number>(key, fallback, {
    schema: pipe(number(), finite(), minValue(min), maxValue(max)),
  });

/** Value constrained to known options by a Standard Schema. */
export const optionSignal = <T extends string | number>(
  key: string,
  fallback: T,
  options: readonly T[],
): SyncedSignal<T> =>
  syncedSignal<T>(key, fallback, {
    schema: picklist(options),
  });

/** Hex color constrained by a Standard Schema. */
export const colorSignal = (
  key: string,
  fallback: string,
): SyncedSignal<string> =>
  syncedSignal<string>(key, fallback, {
    schema: pipe(string(), hexColor()),
  });

/** Boolean constrained by a Standard Schema. */
export const booleanSignal = (
  key: string,
  fallback: boolean,
): SyncedSignal<boolean> =>
  syncedSignal<boolean>(key, fallback, {
    schema: boolean(),
  });

/** Whether a Standard Schema result is async. */
const isPromiseLike = <T>(value: T | Promise<T>): value is Promise<T> =>
  typeof (value as { then?: unknown }).then === "function";

/** Reads JSON text as an unvalidated value. */
const parseJson = (raw: string): unknown => JSON.parse(raw) as unknown;

/** Writes a value as JSON text. */
const stringifyJson = (value: unknown): string => {
  const raw = JSON.stringify(value);
  if (raw === undefined) {
    throw new TypeError("syncedSignal value is not JSON-serializable");
  }
  return raw;
};
