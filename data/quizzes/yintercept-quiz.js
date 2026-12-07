const yInterceptQuiz = {
  id: "yIntercept-quiz-1",
  title: "Y-Intercept Quiz",
  minutesPerQuestion: 1.5,
 
  // Where this quiz sits in the sequence (used for the "Continue" link on the results screen).
  after: {
    title: "Y-Intercept",
    href: "/workbook/parabola/quadratic-functions-graphs-and-points/y-intercept",
  },
  next: {
    title: "Vertex",
    href: "/workbook/parabola/quadratic-functions-graphs-and-points/vertex",
  },
 
  // Served in exactly this order.
  questionIds: [
    "Par52777",
    "Par75590",
    "Par39233",
    "Par20571",
    "Par36176",
    "Par21255",
    "Par72857",
    "Par44799",
    "Par55209"
  ],
};
 
export default yInterceptQuiz;