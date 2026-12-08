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
      ...asWorked(["Par92601"]),
      ...asGuided(["Par92601"]),
      practice: asPractice(["Par72374","Par80934"]),
      additionalPractice: asAdditional(["Par44799","Par18469","Par44799","Par24841"]),
    },

    // Problem 4
    {
      ...asWorked(["Par39735"]),
      ...asGuided(["Par21255"]),
      practice: asPractice(["Par26799","Par61621"]),
      additionalPractice: asAdditional(["Par55334","Par58609","Par48927","Par24748"]),
    },

    // Problem 5
    {
      ...asWorked(["Par72857"]),
      ...asGuided(["Par90047"]),
      practice: asPractice(["Par65114","Par97762"]),
      additionalPractice: asAdditional(["Par99355","Par93627","Par86241","Par75862"]),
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
      ...asWorked(["Par13517"]),
      ...asGuided(["Par55209"]),
      practice: asPractice(["Par84465","Par42054"]),
      additionalPractice: asAdditional(["Par13031","Par38785","Par19287","Par17548"]),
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