import type { Metadata } from "next";
import Link from "next/link";
import { Deck } from "@/components/Deck";
import { EnvelopeDiagram } from "@/components/Mark";
import { allLessons, getCourses, isVisible, splitTitle, totalHours } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: `${SITE_URL}/` } };

export default function Home() {
  const courses = getCourses();
  const anyReady = courses.some((course) => allLessons(course).some(isVisible));
  const refs = courses.map((course) => new Set(allLessons(course).map((lesson) => lesson.ref)));
  const shared = [...refs[0]].filter((ref) => refs.every((set) => set.has(ref))).length;

  return (
    <>
      <section className="wrap hero">
        <div>
          <h1>From calling an LLM to shipping software that holds up</h1>
          <p className="lead">
            Free courses for working engineers, in TypeScript, Python and Go. Every lesson teaches one idea in one to
            five minutes.
          </p>
          <p className="actions">
            <a className="button" href="#courses">See the courses</a>
            <a className="text-link" href="#sample">Try a sample lesson</a>
          </p>
        </div>
        <EnvelopeDiagram />
      </section>

      <section className="wrap section" id="courses">
        <div className="section-head">
          <h2>Pick the language you work in</h2>
          <p>
            The courses share {shared} lessons on the ideas that don’t change between languages. The labs and the
            final project are specific to each.
            {!anyReady && " The curriculum is set and the first lessons are being written."}
          </p>
        </div>
        <ul className="course-list">
          {courses.map((course) => {
            const { name, language } = splitTitle(course.title);
            return (
              <li key={course.id}>
                <Link href={`/courses/${course.id}/`}>
                  <h3>{language}</h3>
                  <div>
                    <p className="course-name">{name}</p>
                    <p>{course.subtitle}</p>
                  </div>
                  <p className="course-facts">
                    {allLessons(course).length} lessons, {totalHours(course)} hours
                    <br />
                    You build: {course.capstone.name}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="wrap section" id="sample">
        <div className="section-head">
          <h2>What a lesson looks like</h2>
          <p>
            Each lesson has a written tutorial and a short slide deck, with a video to follow. This sample shows how
            to keep a model’s answers inside rules you control.
          </p>
        </div>
        <Deck path="templates/lesson/slides/index.html" title="Sample lesson: put every model call inside code that checks it" />
      </section>
    </>
  );
}
