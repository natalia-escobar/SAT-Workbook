import { asWorked, asGuided, asPractice, asAdditional } from "@/lib/questions";

const vertex = {
  name: "Parabola",
  lesson: "Vertex",
  workedProblems: [

    // Problem 1

    {
      ...asWorked("Par14528"),
      ...asGuided("Par43778"),
      practice: asPractice(["Par14410", "Par37818"]),
      additionalPractice: asAdditional([
        "Par13370",
        "Par88716",
        "Par51052",
        "Par67506",
      ]),
    },

    // Problem 2

    {
      ...asWorked("Par48640"),
      ...asGuided("Par68850"),
      practice: asPractice(["Par94588", "Par27979"]),
      additionalPractice: asAdditional([
        "Par13760",
        "Par14813",
        "Par97817",
        "Par69700",
      ]),
    },

    // Problem 3

    {
      ...asWorked("Par43062"),
      ...asGuided("Par33532"),
      practice: asPractice(["Par84764", "Par67315"]),
      additionalPractice: asAdditional(["Par72118", "Par45915", "Par14646"]),
    },

    // Problem 4

    {
      ...asWorked("Par68182"),
      ...asGuided("Par84343"),
      practice: asPractice(["Par68122", "Par56202"]),
      additionalPractice: asAdditional(["Par19620", "Par24698", "Par86990"]),
    },

    // Problem 5

    {
      ...asWorked(["Par39776", "Par68771", "Par95016"]),
      ...asGuided(["Par60720", "Par92347", "Par75661"]),
      practice: asPractice(["Par31371", "Par17950"]),
      additionalPractice: asAdditional(["Par50197", "Par19595", "Par52263", "Par29852"]),
    },

    // Problem 6

    {
      ...asWorked("Par82924"),
      ...asGuided("Par59345"),
      practice: asPractice(["Par51153", "Par91290"]),
      additionalPractice: asAdditional(["Par44233", "Par50366", "Par19723"]),
    },

    // Problem 7

    {
      ...asWorked("Par53992"),
      ...asGuided("Par50697"),
      practice: asPractice(["Par82510", "Par73919"]),
      additionalPractice: asAdditional(["Par43366", "Par95357", "Par51416"]),
    },

    // Problem 8

    {
      ...asWorked("Par16595"),
      ...asGuided("Par62593"),
      practice: asPractice(["Par65886", "Par42620"]),
      additionalPractice: asAdditional(["Par92631", "Par21329", "Par22939", "Par51978"]),
    },
  ],
};

export default vertex;