/** The shapes of the Orgo I draft. Plan: documentation/designs/orgo1-draft.md. */

export interface O1Lesson {
  /** Always starts "o1-", so it can never be an Orgo II id. */
  readonly id: string;
  readonly title: string;
  /** What the lesson teaches, from the outline. */
  readonly skill: string;
  /** The common mistake it works on, from the outline. */
  readonly mistake: string;
  /** What the outline said existed when it was written. The page counts real questions instead (lessons.ts). */
  readonly start: "have" | "part" | "new";
  readonly optional?: boolean;
}

export interface O1Checkpoint {
  readonly id: string;
  readonly skill: string;
}

export interface O1Section {
  readonly number: number;
  readonly title: string;
  readonly lessons: readonly O1Lesson[];
  readonly checkpoint: O1Checkpoint | null;
}

export interface O1Unit {
  readonly letter: string;
  readonly title: string;
  readonly goal: string;
  readonly sections: readonly O1Section[];
}
