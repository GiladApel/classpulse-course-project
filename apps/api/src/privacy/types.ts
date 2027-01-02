/** Who the data is about. `studentNumber` is the key of their rows; it is empty until the first sign-in as a student. */
export interface DataSubject {
  id: string;
  email: string;
  studentNumber: string;
}

export type PersonalRows = Record<string, Record<string, unknown>[]>;

/** Everything stored about one person, wherever it is (FR-EV-03). */
export interface PersonalDataStore {
  /** Rows by kind, in the words of the person's own actions: names of courses and lessons, never ids. */
  collect(person: DataSubject): Promise<PersonalRows>;
  /** Deletes the rows and then the account, so that a run that failed in the middle can be started again. Returns how many rows. */
  erase(person: DataSubject): Promise<number>;
}
