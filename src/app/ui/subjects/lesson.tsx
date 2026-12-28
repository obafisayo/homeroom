"use client";

import type { Rule } from "@/core/rule";
import type { LessonSkill } from "@/core/subjects";
import { Fraction, RuleFraction } from "../fraction";
import type { Task } from "../network";
import { plainFormula } from "../words";
import { LessonPicture } from "./lesson-picture";

export type LessonView = Extract<Task["result"], { kind: LessonSkill }>;

/** Yellow is only for the class's mistake. */
function Answer({ text, mistake = false }: { text: string; mistake?: boolean }) {
  const [n, d] = text.split("/");
  if (d) return <Fraction n={n} d={d} marked={mistake} />;
  return mistake ? <mark className="px-[0.2em]">{text}</mark> : <span>{text}</span>;
}

const Formula = ({ rule, marked = false }: { rule: Rule; marked?: boolean }) => {
  if (rule.bottom !== "1") return <RuleFraction rule={rule} marked={marked} />;
  const text = plainFormula(rule.top);
  return marked ? <mark className="px-[0.2em]">{text}</mark> : <span>{text}</span>;
};

function Found({ result }: { result: LessonView }) {
  const { rule, ruleText, letters, explanation, method, right, students, test, same } = result;
  if (!explanation) return null;
  return (
    <div className="mt-4 max-w-[46em]">
      <h3 className="font-bold">The mistake it found</h3>
      <p className="mt-1">{explanation}</p>
      <p className="mt-2">
        {rule && letters && (
          <>
            <Formula rule={rule} marked />, where the letters are {letters}
          </>
        )}
        {ruleText && <mark className="px-[0.2em]">{ruleText}</mark>}
      </p>
      {method && (
        <p className="mt-2">
          <strong>The right way:</strong> {method}
          {right && (
            <>
              {" "}
              As a formula: <Formula rule={right} />
            </>
          )}
        </p>
      )}
      {students !== null && (
        <p className="mt-2">
          <strong>{students}</strong> of 30 students gave this answer to at least 8 of the 12 questions.
        </p>
      )}
      {test && (
        <p className="mt-2">
          Tested on 4 questions it never saw, it predicted <strong>{test.matched}</strong> of {test.wrong}{" "}
          wrong answers.{" "}
          {same
            ? "It gives the same answers as the mistake hidden in this class."
            : "It is close to the hidden mistake, but not the same."}
        </p>
      )}
    </div>
  );
}

/** A class in any subject: what the students wrote, what was found, and what to ask next. */
export function LessonResult({ result }: { result: LessonView }) {
  const { quiz, practice, topic } = result;
  const shown = practice.find(({ at, faulty }) => at && faulty);
  return (
    <>
      <Found result={result} />
      {shown?.at && shown.faulty && (
        <LessonPicture
          topic={topic}
          ask={shown.ask}
          at={shown.at}
          right={shown.right}
          faulty={shown.faulty}
        />
      )}
      <div className="mt-5 grid gap-8 lg:grid-cols-2">
        <table className="w-full self-start text-left">
          <caption className="pb-2 text-left font-bold">What the agent saw</caption>
          <thead>
            <tr className="border-b border-ink">
              <th className="py-2 pr-3">Question</th>
              <th className="pr-3">Right</th>
              <th>Most common wrong answer</th>
            </tr>
          </thead>
          <tbody>
            {quiz.map(({ ask, right, common }) => (
              <tr key={ask} className="border-b border-line">
                <td className="py-2 pr-3">{ask}</td>
                <td className="pr-3">
                  <Answer text={right} />
                </td>
                <td>
                  {common && (
                    <>
                      <Answer text={common.answer} mistake /> from {common.students} students
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {practice.length > 0 && (
          <div>
            <h3 className="font-bold">New questions that show who still makes it</h3>
            <p className="mt-1">Written by code from the mistake, so there is nothing to check by hand.</p>
            <ol className="mt-2 list-decimal pl-6">
              {practice.map(({ ask, right, faulty }) => (
                <li key={ask} className="border-t border-line py-2">
                  {ask}
                  <br />
                  Right: <Answer text={right} />. With the mistake: <Answer text={faulty ?? "none"} mistake />
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </>
  );
}
