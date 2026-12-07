import { asWorked, asGuided, asPractice, asAdditional } from "@/lib/questions";

const yIntercept = {
  name: "Parabola",
  lesson: "Y-Intercept",
  workedProblems: [
    // Problem 1
    {
      ...asWorked(["Par70373"]),
      ...asGuided(["Par64795"]),
      practice: asPractice(["Par52998","Par52777"]),
      additionalPractice: asAdditional(["Par44396","Par89177","Par23410","Par80558"]),
    },

    // Problem 2
    {
      ...asWorked(["Par95921"]),
      ...asGuided(["Par72550"]),
      practice: asPractice(["Par75068","Par68539"]),
      additionalPractice: asAdditional(["Par89022","Par36176","Par60944","Par83398"]),
    },

    // Problem 3
    {
      ...asWorked(["Par-YInt-3-E-1"]),
      ...asGuided(["Par-YInt-3-GP-1"]),
      practice: asPractice(["Par-YInt-3-Q-1","Par-YInt-3-Q-2"]),
      additionalPractice: asAdditional(["Par-YInt-3-AQ-1","Par-YInt-3-AQ-2","Par-YInt-3-AQ-3","Par-YInt-3-AQ-4"]),
    },

    // Problem 4
    {
      ...asWorked(["Par-YInt-4-E-1"]),
      ...asGuided(["Par-YInt-4-GP-1"]),
      practice: asPractice(["Par-YInt-4-Q-1","Par-YInt-4-Q-2"]),
      additionalPractice: asAdditional(["Par-YInt-4-AQ-1","Par-YInt-4-AQ-2","Par-YInt-4-AQ-3","Par-YInt-4-AQ-4"]),
    },

    // Problem 5
    {
      ...asWorked(["Par-YInt-5-E-1"]),
      ...asGuided(["Par-YInt-5-GP-1"]),
      practice: asPractice(["Par-YInt-5-Q-1","Par-YInt-5-Q-2"]),
      additionalPractice: asAdditional(["Par-YInt-5-AQ-1","Par-YInt-5-AQ-2","Par-YInt-5-AQ-3","Par-YInt-5-AQ-4"]),
    },

    // Problem 6
    {
      ...asWorked(["Par19703","Par20781","Par75590","Par12271","Par65514"]),
      ...asGuided(["Par96045","Par45731","Par66706","Par21111"]),
      practice: asPractice(["Par98837","Par24831"]),
      additionalPractice: asAdditional(["Par68295","Par77863","Par54234"]),
    },

    // Problem 7
    {
      ...asWorked(["Par-YInt-7-E-1"]),
      ...asGuided(["Par-YInt-7-GP-1"]),
      practice: asPractice(["Par-YInt-7-Q-1","Par-YInt-7-Q-2"]),
      additionalPractice: asAdditional(["Par-YInt-7-AQ-1","Par-YInt-7-AQ-2","Par-YInt-7-AQ-3","Par-YInt-7-AQ-4"]),
    },

    // Problem 8
    {
      ...asWorked(["Par16540"]),
      ...asGuided(["Par88524"]),
      practice: asPractice(["Par53325","Par21426"]),
      additionalPractice: asAdditional(["Par64774","Par20571","Par88311","Par21187"]),
    },
  ],
};

export default yIntercept;