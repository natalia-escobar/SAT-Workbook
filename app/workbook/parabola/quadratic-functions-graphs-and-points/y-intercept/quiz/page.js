import yInterceptQuiz from "@/data/quizzes/yintercept-quiz";
import { asQuiz } from "@/lib/questions";
import QuizView from "@/components/QuizView";
 
export default function yInterceptQuizPage() {
  return <QuizView quiz={asQuiz(yInterceptQuiz)} />;
}
 