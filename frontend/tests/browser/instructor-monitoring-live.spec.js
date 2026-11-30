import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function signIn(page, email = 'instructor@browser.test', password = 'Browser-test-2026') {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

async function openCourse(page, name) {
  await page.getByRole('navigation', { name: 'Teaching modules' }).getByRole('link', { name: 'Dashboard' }).click()
  const card = page.getByRole('region', { name: 'Assigned course catalog' }).getByRole('link', { name, exact: true })
  await expect(card.getByRole('heading', { name, level: 2 })).toHaveCSS('font-size', '16px')
  const coursePath = await card.getAttribute('href')
  await card.locator('img').click()
  await expect(page).toHaveURL(`${coursePath}/materials`)
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  await expect(courseSection(page, 'Materials')).toHaveAttribute('aria-current', 'page')
  return coursePath
}

function courseSection(page, name) {
  return page.getByRole('navigation', { name: 'Course sections' }).getByRole('link', { name, exact: true })
}

async function expectSameRow(search, action) {
  await expect(search).toBeVisible()
  await expect(action).toBeVisible()
  expect((await action.boundingBox()).y).toBeCloseTo((await search.boundingBox()).y, 0)
}

async function expectAcademicFieldFocus(field) {
  await expect(field).toBeFocused()
  await expect(field).toHaveCSS('outline-style', 'none')
  await expect(field).toHaveCSS('box-shadow', 'none')
  await expect(field).toHaveCSS('border-top-color', 'rgb(79, 93, 110)')
  await expect(field).toHaveCSS('background-color', 'rgb(247, 249, 252)')
}

async function expectDetailsUnderTitle(title) {
  await expect(title).toBeVisible()
  const details = title.locator('..').locator('.course-activity-details')
  await expect(details).toBeVisible()

  const titleBox = await title.boundingBox()
  const detailsBox = await details.boundingBox()
  expect(detailsBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height)
  expect(detailsBox.x).toBeCloseTo(titleBox.x, 0)
}

async function openStudentView(page, courseName, view) {
  await openCourse(page, courseName)
  await courseSection(page, 'Students').click()
  await page.getByRole('navigation', { name: 'Student views' }).getByRole('link', { name: view, exact: true }).click()
}

test('live API: instructor Monitor Students gradebook, progress tracking, exception flows, and read-only enforcement (desktop)', async ({ page }) => {
  const nonGetMonitoringRequests = []
  page.on('request', (req) => {
    if (req.url().includes('/monitoring/') && req.method() !== 'GET') {
      nonGetMonitoringRequests.push(`${req.method()} ${req.url()}`)
    }
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await signIn(page)
  await expect(page).toHaveURL(/\/instructor\/dashboard$/)
  await openStudentView(page, 'Database Systems', 'Gradebook')
  await expect(page).toHaveURL(/\/instructor\/courses\/[^/]+\/students\?view=gradebook$/)

  await expect(page.getByRole('table', { name: 'Course gradebook', exact: true })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Course gradebook', exact: true })).toContainText('Second Student')
  await expect(page.getByRole('table', { name: 'Course gradebook', exact: true })).toContainText('8.5 / 10')
  await expect(page.getByRole('table', { name: 'Course gradebook', exact: true })).toContainText('Needs Grading')
  await expect(page.getByRole('table', { name: 'Course gradebook', exact: true })).toContainText('8 / 10')

  await page.evaluate(() => document.fonts.ready)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // Compact laptop width check (1024px)
  await page.setViewportSize({ width: 1024, height: 900 })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.setViewportSize({ width: 1440, height: 900 })

  // Student detail inspection modal (read-only) + Escape dismiss
  await page.getByRole('button', { name: 'Details for Second Student', exact: true }).click()
  const modal = page.getByRole('dialog')
  await expect(modal).toBeVisible()
  await expect(modal).toContainText('ER Modeling Lab')
  await expect(modal).toContainText('Strong ER model.')
  await expect(modal).toContainText('Relational Algebra Quiz')
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)

  // Alternate Flow 5.2: Track Learning Progress
  await page.getByRole('link', { name: 'Learning Progress', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Student learning progress', exact: true })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Student learning progress', exact: true })).toContainText('2 / 2')
  await expect(page.getByRole('table', { name: 'Student learning progress', exact: true })).toContainText('1 / 1')
  await expect(page.getByRole('table', { name: 'Student learning progress', exact: true })).toContainText('On Track')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  // Exception 3.1: No Students Enrolled (CS105)
  await openStudentView(page, 'Data Structures', 'Learning Progress')
  await expect(page.getByRole('heading', { name: 'No students enrolled in this course' })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  // Exception 6.1: No Academic Data Available (CS106)
  await openStudentView(page, 'Operating Systems', 'Learning Progress')
  await expect(page.getByRole('heading', { name: 'No academic data available yet' })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  // Exception 6.2: Data Retrieval Failed + Retry recovery
  await openStudentView(page, 'Database Systems', 'Learning Progress')
  await expect(page.getByRole('table', { name: 'Student learning progress', exact: true })).toBeVisible()

  await page.route('**/api/instructor/courses/*/monitoring/*', async (route) => {
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'error',
        code: 'MONITORING_RETRIEVAL_FAILED',
        message: 'Unable to retrieve student monitoring data. Please try again.',
      }),
    })
  })

  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  const alert = page.getByRole('alert')
  await expect(alert).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await page.unroute('**/api/instructor/courses/*/monitoring/*')
  await alert.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Student learning progress', exact: true })).toBeVisible()

  // Post-condition: read-only GET requests only
  expect(nonGetMonitoringRequests).toEqual([])
})

test('keeps course navigation around detail screens and resolves legacy links to the correct course', async ({ page }) => {
  await signIn(page)
  await expect(page).toHaveURL(/\/instructor\/dashboard$/)
  const teachingNav = page.getByRole('navigation', { name: 'Teaching modules' })
  await expect(teachingNav.getByRole('link')).toHaveCount(1)
  await expect(teachingNav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  const welcome = page.getByRole('heading', { name: /^Welcome back,/ })
  const catalogTitle = page.getByRole('heading', { name: 'Assigned Courses', exact: true })
  await expect(welcome).toBeVisible()
  await expect(catalogTitle).toBeVisible()
  expect((await catalogTitle.boundingBox()).y).toBeGreaterThan((await welcome.boundingBox()).y)

  await page.goto('/instructor/courses?q=Database')
  await expect(page).toHaveURL(/\/instructor\/dashboard\?q=Database$/)
  const courseSearch = page.getByRole('textbox', { name: 'Filter assigned courses' })
  await expect(courseSearch).toHaveValue('Database')
  await courseSearch.click()
  await expectAcademicFieldFocus(courseSearch)
  const catalog = page.getByRole('region', { name: 'Assigned course catalog' })
  await expect(catalog.getByRole('link', { name: 'Database Systems', exact: true })).toBeVisible()
  await expect(catalog.getByRole('link', { name: 'Data Structures', exact: true })).toHaveCount(0)
  await catalog.getByRole('button', { name: 'Table view' }).click()
  await expect(catalog.getByRole('table')).toBeVisible()
  await catalog.getByRole('button', { name: 'Grid view' }).click()
  await catalog.getByRole('button', { name: 'Reset' }).click()
  await page.getByRole('button', { name: 'Inactive', exact: true }).click()
  await expect(catalog.getByText('No matching courses found')).toBeVisible()
  await page.getByRole('button', { name: 'All Courses', exact: true }).click()

  const databasePath = await openCourse(page, 'Database Systems')
  await courseSection(page, 'Overview').click()
  await expect(page).toHaveURL(`${databasePath}/overview`)
  await expect(page.getByRole('heading', { name: 'Course Overview' })).toBeVisible()
  await courseSection(page, 'Materials').click()
  const content = page.getByRole('region', { name: 'Materials', exact: true })
  const search = content.getByRole('searchbox', { name: 'Search course content' })
  const typeFilter = content.getByRole('combobox', { name: 'Filter course content by activity type' })
  const uploadButton = content.getByRole('button', { name: 'Upload Material', exact: true })
  await expect(content.getByRole('heading', { name: 'Course Content', exact: true })).toHaveCount(0)
  await expectSameRow(search, uploadButton)
  await search.click()
  await expectAcademicFieldFocus(search)
  await page.keyboard.press('Tab')
  await expectAcademicFieldFocus(typeFilter)
  await uploadButton.click()
  const upload = page.getByRole('dialog', { name: 'Upload Learning Material' })
  await expect(upload).toContainText('DBI202 — Database Systems')
  await upload.getByRole('button', { name: 'Cancel' }).click()

  const outline = page.getByRole('navigation', { name: 'Course outline' })
  await expect(outline.getByRole('link', { name: 'Relational Algebra Quiz' })).toBeVisible()
  await page.getByRole('button', { name: 'Hide course outline' }).click()
  await expect(outline).toBeHidden()
  await page.getByRole('button', { name: 'Show course outline' }).click()
  await outline.getByRole('link', { name: 'ER Modeling Lab' }).click()
  const assignment = content.getByRole('link', { name: 'ER Modeling Lab', exact: true })
  await expect(assignment).toBeFocused()
  await expectDetailsUnderTitle(assignment)
  await expectDetailsUnderTitle(content.getByRole('link', { name: 'Relational Algebra Quiz' }))
  await typeFilter.selectOption('quizzes')
  await expect(assignment).toHaveCount(0)
  await typeFilter.selectOption('')
  await assignment.click()
  await expect(page.getByRole('heading', { name: 'ER Modeling Lab' })).toBeVisible()
  await expect(courseSection(page, 'Assignments')).toHaveAttribute('aria-current', 'page')
  const assignmentId = new URL(page.url()).pathname.split('/').at(-1)
  await page.goto(`/instructor/assignments/${assignmentId}`)
  await expect(page).toHaveURL(`${databasePath}/assignments/${assignmentId}`)

  await page.getByRole('navigation', { name: 'Teaching modules' }).getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByRole('heading', { name: 'Assigned Courses', exact: true })).toBeVisible()
  await expect(page.getByText('Awaiting Grading', { exact: true })).toBeVisible()
  await expect(page.getByText('Open Quizzes', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Submissions Awaiting Grading' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Assessment Windows & Deadlines' })).toHaveCount(0)

  await openCourse(page, 'Database Systems')
  await courseSection(page, 'Assignments').click()
  const assignments = page.getByRole('region', { name: 'Assignments', exact: true })
  const searchAssignments = assignments.getByRole('searchbox', { name: 'Search assignments' })
  const createAssignment = assignments.getByRole('button', { name: 'Create Assignment' })
  await expect(assignments.getByRole('heading', { name: 'Assignments & Grading' })).toHaveCount(0)
  await expectSameRow(searchAssignments, createAssignment)
  const assignmentFilter = assignments.getByRole('combobox', { name: 'Filter assignments by status' })
  await searchAssignments.click()
  await page.keyboard.press('Tab')
  await expectAcademicFieldFocus(assignmentFilter)
  await assignmentFilter.selectOption('NEEDS_GRADING')
  const pendingAssignment = assignments.getByRole('link', { name: 'SQL Query Practice', exact: true })
  await expect(pendingAssignment).toBeVisible()
  await expect(assignments.getByRole('link', { name: 'ER Modeling Lab', exact: true })).toHaveCount(0)
  await pendingAssignment.click()
  await expect(page.getByRole('heading', { name: 'SQL Query Practice' })).toBeVisible()
  await expect(courseSection(page, 'Assignments')).toHaveAttribute('aria-current', 'page')
  await page.getByRole('button', { name: 'Grade', exact: true }).click()
  const gradeDialog = page.getByRole('dialog', { name: 'Grade Submission — Second Student' })
  await expect(gradeDialog).toBeVisible()
  await gradeDialog.getByRole('button', { name: 'Cancel', exact: true }).click()

  await courseSection(page, 'Quizzes').click()
  const quizzes = page.getByRole('region', { name: 'Quizzes', exact: true })
  const searchQuizzes = quizzes.getByRole('searchbox', { name: 'Search quizzes' })
  const createQuiz = quizzes.getByRole('link', { name: 'Create Quiz' })
  await expect(quizzes.getByRole('heading', { name: 'Quizzes & Assessments' })).toHaveCount(0)
  await expectSameRow(searchQuizzes, createQuiz)
  await searchQuizzes.click()
  await page.keyboard.press('Tab')
  await expectAcademicFieldFocus(quizzes.getByRole('combobox', { name: 'Filter quizzes by status' }))
  const quizRow = quizzes.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Relational Algebra Quiz' }) })
  await expect(quizRow.getByText(/^Opened /)).toBeVisible()
  await expect(quizRow.getByText(/^Closes /)).toBeVisible()
  await quizRow.getByRole('link', { name: 'Results' }).click()
  await expect(page.getByRole('heading', { name: 'Relational Algebra Quiz — Results' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to Quizzes' }).click()
  await createQuiz.click()
  await expect(page.getByRole('heading', { name: 'Create New Quiz' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to Quizzes' }).click()
  await expect(page).toHaveURL(`${databasePath}/quizzes`)

  await page.setViewportSize({ width: 375, height: 812 })
  await expectSameRow(searchQuizzes, createQuiz)
  await expectDetailsUnderTitle(quizzes.getByRole('link', { name: 'Relational Algebra Quiz' }))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await courseSection(page, 'Assignments').click()
  await expectSameRow(searchAssignments, createAssignment)
  await expectDetailsUnderTitle(assignments.getByRole('link', { name: 'ER Modeling Lab' }))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await courseSection(page, 'Materials').click()
  await expectSameRow(search, uploadButton)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  const operatingSystemsPath = await openCourse(page, 'Operating Systems')
  await page.goto(`${operatingSystemsPath}/assignments/${assignmentId}`)
  await expect(page.getByRole('alert')).toContainText('does not belong to the selected course')
  await expect(page.getByRole('heading', { name: 'ER Modeling Lab' })).toHaveCount(0)

  await courseSection(page, 'Students').click()
  await expect(page.getByRole('link', { name: 'Message Second Student' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('link', { name: 'Message Second Student' }).click()
  await expect(page.getByRole('heading', { name: 'Second Student' })).toBeVisible()
  await expect(page.getByText('CS106 — Operating Systems', { exact: true })).toBeVisible()
})
