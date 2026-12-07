import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-admin-enquiries-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'

const [
  { default: session },
  { default: mongoose },
  { default: User },
  { default: Enquiry },
  { default: Notification },
  { default: argon2 },
  { createApp },
] = await Promise.all([
  import('express-session'),
  import('mongoose'),
  import('../src/models/User.js'),
  import('../src/models/Enquiry.js'),
  import('../src/models/Notification.js'),
  import('argon2'),
  import('../src/app.js'),
])

let server
let baseUrl
let previousReadyState

before(async () => {
  previousReadyState = mongoose.connection.readyState
  mongoose.connection.readyState = 1
  server = createApp(new session.MemoryStore()).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
  mongoose.connection.readyState = previousReadyState
})

function queryResult(value) {
  return {
    select() { return this },
    sort() { return this },
    skip() { return this },
    limit() { return this },
    lean() { return this },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject)
    },
  }
}

async function login(email, password) {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const csrfCookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: csrfCookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ email, password }),
  })
  assert.equal(loginResponse.status, 200)
  const result = await loginResponse.json()
  return {
    cookie: loginResponse.headers.get('set-cookie').split(';')[0],
    csrfToken: result.csrfToken,
  }
}

test('admin enquiry APIs enforce roles and support safe listing, detail, and status updates', async (context) => {
  const password = 'Correct Horse Battery 123!'
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
  })
  const adminUser = {
    _id: 'admin-enquiries-admin',
    id: 'admin-enquiries-admin',
    name: 'Studio Admin',
    email: 'admin@example.test',
    role: 'admin',
    accountStatus: 'active',
    emailVerified: true,
    sessionVersion: 0,
    passwordHash,
    createdAt: new Date(),
  }
  const customerUser = {
    ...adminUser,
    _id: 'admin-enquiries-customer',
    id: 'admin-enquiries-customer',
    name: 'Regular Customer',
    email: 'customer@example.test',
    role: 'customer',
  }
  const users = new Map([
    [adminUser.email, adminUser],
    [customerUser.email, customerUser],
  ])
  const usersById = new Map([
    [adminUser.id, adminUser],
    [customerUser.id, customerUser],
  ])
  context.mock.method(User, 'findOne', (filter) => queryResult(users.get(filter.email) || null))
  context.mock.method(User, 'findById', (id) => queryResult(usersById.get(id.toString()) || null))

  const enquiryId = '65f000000000000000000001'
  const listEnquiry = {
    _id: enquiryId,
    name: 'Ada Customer',
    email: 'ada@example.test',
    phone: '9876543210',
    projectType: 'Business website',
    budget: '₹50,000–₹1,00,000',
    status: 'new',
    emailVerified: true,
    createdAt: new Date('2026-10-12T10:30:00.000Z'),
  }
  const detailEnquiry = {
    ...listEnquiry,
    businessName: 'Ada Studio',
    projectDescription: 'A new website for our business.',
    emailVerifiedAt: new Date('2026-10-12T10:35:00.000Z'),
    updatedAt: new Date('2026-10-12T10:35:00.000Z'),
  }
  let listFilter
  let listProjection
  let listSkip
  let listLimit
  let detailProjection
  let statusUpdate
  let updatedEnquiry = { ...detailEnquiry, status: 'contacted' }
  context.mock.method(Enquiry, 'find', (filter) => {
    listFilter = filter
    return {
      ...queryResult([listEnquiry]),
      select(fields) {
        listProjection = fields
        return this
      },
      sort() { return this },
      skip(value) { listSkip = value; return this },
      limit(value) { listLimit = value; return this },
      lean() { return this },
    }
  })
  const enquiryCountFilters = []
  context.mock.method(Enquiry, 'countDocuments', async (filter) => {
    enquiryCountFilters.push(filter)
    return filter.status?.$in ? 7 : 42
  })
  let customerCountFilter
  context.mock.method(User, 'countDocuments', async (filter) => {
    customerCountFilter = filter
    return 3
  })
  let activityFilter
  let activityProjection
  context.mock.method(Notification, 'find', (filter) => {
    activityFilter = filter
    return {
      select(fields) {
        activityProjection = fields
        return this
      },
      sort() { return this },
      limit() { return this },
      lean() { return this },
      then(resolve, reject) {
        return Promise.resolve([{
          _id: '65f000000000000000000010',
          title: 'Enquiry received',
          message: 'A new verified enquiry is ready for review.',
          type: 'enquiry',
          isRead: false,
          createdAt: new Date('2026-10-12T10:35:00.000Z'),
        }]).then(resolve, reject)
      },
    }
  })
  context.mock.method(Enquiry, 'findById', () => ({
    select(fields) {
      detailProjection = fields
      return this
    },
    lean() { return this },
    then(resolve, reject) {
      return Promise.resolve(detailEnquiry).then(resolve, reject)
    },
  }))
  context.mock.method(Enquiry, 'findOneAndUpdate', (filter, update, options) => {
    statusUpdate = { filter, update, options }
    return {
      select(fields) {
        detailProjection = fields
        return this
      },
      lean() { return this },
      then(resolve, reject) {
        return Promise.resolve(updatedEnquiry).then(resolve, reject)
      },
    }
  })

  const unauthenticated = await fetch(`${baseUrl}/api/admin/enquiries`)
  assert.equal(unauthenticated.status, 401)

  const customerSession = await login(customerUser.email, password)
  const forbidden = await fetch(`${baseUrl}/api/admin/enquiries`, {
    headers: { Cookie: customerSession.cookie },
  })
  assert.equal(forbidden.status, 403)

  const adminSession = await login(adminUser.email, password)
  const dashboardResponse = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Cookie: adminSession.cookie },
  })
  assert.equal(dashboardResponse.status, 200)
  const dashboardBody = await dashboardResponse.json()
  assert.deepEqual(dashboardBody.summary, {
    totalEnquiries: 42,
    pendingEnquiries: 7,
    customers: 3,
  })
  assert.equal(dashboardBody.activities[0].title, 'Enquiry received')
  assert.deepEqual(enquiryCountFilters.slice(0, 2), [
    {},
    { status: { $in: ['pending_verification', 'new', 'contacted', 'in_progress'] } },
  ])
  assert.deepEqual(customerCountFilter, { role: 'customer' })
  assert.deepEqual(activityFilter, { recipient: adminUser._id })
  assert.doesNotMatch(activityProjection, /recipient|password|token|secret/i)

  const customerDashboard = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Cookie: customerSession.cookie },
  })
  assert.equal(customerDashboard.status, 403)

  const listResponse = await fetch(
    `${baseUrl}/api/admin/enquiries?search=Ada.%2A&status=new&page=2&limit=20`,
    { headers: { Cookie: adminSession.cookie } },
  )
  assert.equal(listResponse.status, 200)
  const listBody = await listResponse.json()
  assert.equal(listBody.enquiries.length, 1)
  assert.equal(listBody.enquiries[0].email, 'ada@example.test')
  assert.equal(listBody.pagination.total, 42)
  assert.equal(listBody.pagination.pages, 3)
  assert.equal(listSkip, 20)
  assert.equal(listLimit, 20)
  assert.equal(listFilter.status, 'new')
  assert.equal(listFilter.$or.length, 3)
  assert.equal(listFilter.$or[0].name.source, 'Ada\\.\\*')
  assert.doesNotMatch(listProjection, /Otp|deduplication|password/i)

  const detailResponse = await fetch(`${baseUrl}/api/admin/enquiries/${enquiryId}`, {
    headers: { Cookie: adminSession.cookie },
  })
  assert.equal(detailResponse.status, 200)
  const detailBody = await detailResponse.json()
  assert.equal(detailBody.enquiry.projectDescription, detailEnquiry.projectDescription)
  assert.equal(Object.hasOwn(detailBody.enquiry, 'emailVerificationOtpHash'), false)
  assert.equal(Object.hasOwn(detailBody.enquiry, 'deduplicationKey'), false)
  assert.doesNotMatch(detailProjection, /Otp|deduplication|password/i)

  const missingCsrf = await fetch(`${baseUrl}/api/admin/enquiries/${enquiryId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminSession.cookie,
    },
    body: JSON.stringify({ status: 'contacted' }),
  })
  assert.equal(missingCsrf.status, 403)

  const updateResponse = await fetch(`${baseUrl}/api/admin/enquiries/${enquiryId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminSession.cookie,
      'X-CSRF-Token': adminSession.csrfToken,
    },
    body: JSON.stringify({ status: 'contacted' }),
  })
  assert.equal(updateResponse.status, 200)
  assert.equal((await updateResponse.json()).enquiry.status, 'contacted')
  assert.deepEqual(statusUpdate.filter, { _id: enquiryId, emailVerified: true })
  assert.deepEqual(statusUpdate.update, { $set: { status: 'contacted' } })
  assert.equal(statusUpdate.options.runValidators, true)

  const publicListResponse = await fetch(`${baseUrl}/api/enquiries`)
  assert.equal(publicListResponse.status, 404)
})
