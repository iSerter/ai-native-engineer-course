import Link from "next/link";
import { allLessons, type Course, isVisible, kitName, lessonHref, minutes, splitTitle, totalHours } from "@/lib/content";
import { REPO_URL } from "@/lib/site";

export function CoursePage({ course }: { course: Course }) {
  const { name, language } = splitTitle(course.title);
  const lessons = allLessons(course);
  const ready = lessons.filter(isVisible);

  return (
    <div className="wrap">
      <header className="page-head">
        <p className="eyebrow">{language} course</p>
        <h1>{name}</h1>
        <p className="lead">{course.subtitle}</p>
        <p className="facts">
          {course.modules.length} modules, {lessons.length} lessons, about {totalHours(course)} hours.{" "}
          {ready.length === 0
            ? "The curriculum is set and the first lessons are being written."
            : `${ready.length} ${ready.length === 1 ? "lesson is" : "lessons are"} ready.`}
        </p>
        {ready.length > 0 && (
          <p className="actions">
            <Link className="button" href={lessonHref(course, ready[0])}>Start learning</Link>
          </p>
        )}
      </header>

      <section className="project">
        <div>
          <h2>What you build: {course.capstone.name}</h2>
          <p>{course.capstone.summary}</p>
          <a className="text-link" href={`${REPO_URL}/blob/main/courses/${course.id}/capstone.md`}>
            Read the project spec
          </a>
        </div>
      </section>

      <section className="about">
        <div>
          <h2>Who it’s for</h2>
          <p>{course.audience}</p>
          <h3>Before you start</h3>
          <ul>{course.prerequisites.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
        <div>
          <h2>What you’ll use</h2>
          <ul>{course.stack.map((item) => <li key={item}>{item}</li>)}</ul>
          {course.zero_cost_path && <p>{course.zero_cost_path}</p>}
        </div>
      </section>

      <section className="section">
        <h2>Curriculum</h2>
        <ol className="modules">
          {course.modules.map((mod) => (
            <li key={mod.number} id={mod.slug}>
              <div className="module-intro">
                <h3><span>{mod.number}</span>{mod.title}</h3>
                <p>{mod.summary}</p>
                <p><strong>Deliverable:</strong> {mod.deliverable}</p>
              </div>
              <ol className="lessons">
                {mod.lessons.map((lesson) => (
                  <li key={lesson.ref}>
                    {isVisible(lesson) ? (
                      <Link href={lessonHref(course, lesson)}>{lesson.title}</Link>
                    ) : (
                      <span>{lesson.title}</span>
                    )}
                    <span className="duration">{minutes(lesson.duration_target_sec)}</span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Optional kits</h2>
          <p>Short extra modules on specific libraries, to take alongside the course.</p>
        </div>
        <dl className="kits">
          {course.recommended_kits.map((kit) => (
            <div key={kit.ref}>
              <dt>{kitName(kit.ref)}</dt>
              <dd>{kit.reason}</dd>
              <dd className="duration">
                {kit.module_numbers.length === 1 ? "Module" : "Modules"} {kit.module_numbers.join(", ")}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
