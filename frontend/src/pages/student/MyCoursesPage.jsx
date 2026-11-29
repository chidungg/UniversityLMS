import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigationType, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { api } from "../../services/api";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { ErrorBanner } from "../../components/ui/ErrorBanner";

const courseStatuses = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

export const MyCoursesPage = () => {
  const [params, setParams] = useSearchParams();
  const { key: locationKey } = useLocation();
  const navigationType = useNavigationType();
  const [previousLocationKey, setPreviousLocationKey] = useState(locationKey);
  const [queryDraft, setQueryDraft] = useState(null);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const searchInput = useRef(null);

  if (previousLocationKey !== locationKey) {
    setPreviousLocationKey(locationKey);
    if (navigationType !== "REPLACE") setQueryDraft(null);
  }

  const query = queryDraft ?? params.get("q") ?? "";
  const search = query.trim();
  const status = courseStatuses.find(({ value }) => value === params.get("status"))?.value ?? "all";
  const hasFilters = Boolean(query) || status !== "all";

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api.getCourses({ q: search, status })
        .then(({ data }) => {
          if (current) setResult({ search, status, retry, courses: data });
        })
        .catch((error) => {
          if (current) setResult({ search, status, retry, error });
        });
    }, search ? 180 : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search, status, retry]);

  const loaded = result?.search === search && result?.status === status && result?.retry === retry;
  const courses = loaded ? result.courses : [];

  function setFilters(nextQuery, nextStatus) {
    const next = new URLSearchParams(params);
    if (nextQuery) next.set("q", nextQuery);
    else next.delete("q");
    if (nextStatus !== "all") next.set("status", nextStatus);
    else next.delete("status");
    setParams(next, { replace: true });
  }

  return (
    <div className="student-courses-page">
      <header className="student-page-heading">
        <h1>My Courses</h1>
      </header>

      <div className="student-course-catalog">
        <div className="student-course-toolbar">
          <Input
            ref={searchInput}
            type="search"
            icon={Search}
            aria-label="Search courses"
            placeholder="Search by course name or code"
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              setQueryDraft(value);
              setFilters(value, status);
            }}
          />
          <Select
            aria-label="Course status"
            options={courseStatuses}
            value={status}
            onChange={(event) => setFilters(query, event.target.value)}
          />
          {hasFilters && (
            <Button
              variant="outline"
              onClick={() => {
                setQueryDraft("");
                setFilters("", "all");
                searchInput.current?.focus();
              }}
            >
              Clear filters
            </Button>
          )}
        </div>

        {!loaded ? (
          <LoadingSpinner message="Loading courses…" />
        ) : result.error ? (
          <ErrorBanner message={result.error.message || "Unable to load courses."} onRetry={() => setRetry(retry + 1)} />
        ) : courses.length === 0 ? (
          <p className="student-course-empty" role="status">
            {hasFilters ? "No matching courses" : "No enrolled courses"}
          </p>
        ) : (
          <ul className="student-course-grid">
            {courses.map((course) => (
              <li key={course._id}>
                <Link className="student-course-card" to={`/student/courses/${course._id}`}>
                  <img
                    className="student-course-card-banner"
                    src="/banner_lms.png"
                    alt=""
                    width="2336"
                    height="744"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="student-course-card-body">
                    <h2>{course.courseName}</h2>
                    <div className="student-course-card-meta">
                      <span>{course.courseCode}</span>
                      {course.isActive === false && <Badge variant="INACTIVE" size="sm" showDot={false} />}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
