import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !publishableKey) {
  throw new Error(
    'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY before running this check.',
  )
}

const newSessionClient = () =>
  createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message)
  }
}

const throwIfError = (result) => {
  if (result.error) throw result.error
  return result.data
}

const collectSettledErrors = (results) =>
  results.flatMap((result) => {
    if (result.status === 'rejected') return [result.reason]
    return result.value.error ? [result.value.error] : []
  })

const clientA = newSessionClient()
const clientB = newSessionClient()
const marker = `rpc-rls-check-${Date.now()}`

let taskAId
let taskBId
let memberAInitialId
let memberAReplacementId
let memberBId
let labelAInitialId
let labelAReplacementId
let labelBId
let testFailure

try {
  const [authA, authB] = await Promise.all([
    clientA.auth.signInAnonymously(),
    clientB.auth.signInAnonymously(),
  ])

  if (authA.error) throw authA.error
  if (authB.error) throw authB.error

  assert(authA.data.user?.id, 'Anonymous sign-in did not return user A.')
  assert(authB.data.user?.id, 'Anonymous sign-in did not return user B.')
  assert(
    authA.data.user.id !== authB.data.user.id,
    'The two anonymous sessions unexpectedly share an identity.',
  )

  const [
    memberAInitial,
    memberAReplacement,
    memberB,
    labelAInitial,
    labelAReplacement,
    labelB,
  ] = await Promise.all([
    clientA
      .from('members')
      .insert({ name: `${marker}-member-a-initial`, avatar_color: '#7c3aed' })
      .select('id')
      .single(),
    clientA
      .from('members')
      .insert({ name: `${marker}-member-a-replacement`, avatar_color: '#2563eb' })
      .select('id')
      .single(),
    clientB
      .from('members')
      .insert({ name: `${marker}-member-b`, avatar_color: '#0ea5e9' })
      .select('id')
      .single(),
    clientA
      .from('labels')
      .insert({ name: `${marker}-label-a-initial`, color: '#f97316' })
      .select('id')
      .single(),
    clientA
      .from('labels')
      .insert({ name: `${marker}-label-a-replacement`, color: '#dc2626' })
      .select('id')
      .single(),
    clientB
      .from('labels')
      .insert({ name: `${marker}-label-b`, color: '#22c55e' })
      .select('id')
      .single(),
  ])

  memberAInitialId = throwIfError(memberAInitial).id
  memberAReplacementId = throwIfError(memberAReplacement).id
  memberBId = throwIfError(memberB).id
  labelAInitialId = throwIfError(labelAInitial).id
  labelAReplacementId = throwIfError(labelAReplacement).id
  labelBId = throwIfError(labelB).id

  const [createdTaskA, createdTaskB] = await Promise.all([
    clientA
      .rpc('create_task_with_relations', {
        p_title: `${marker}-task-a`,
        p_description: `${marker}-description-a`,
        p_priority: 'normal',
        p_due_date: null,
        p_assignee_ids: [memberAInitialId],
        p_label_ids: [labelAInitialId],
      })
      .single(),
    clientB
      .rpc('create_task_with_relations', {
        p_title: `${marker}-task-b`,
        p_description: `${marker}-description-b`,
        p_priority: 'low',
        p_due_date: null,
        p_assignee_ids: [memberBId],
        p_label_ids: [labelBId],
      })
      .single(),
  ])

  const taskA = throwIfError(createdTaskA)
  const taskB = throwIfError(createdTaskB)
  taskAId = taskA.id
  taskBId = taskB.id

  assert(taskA.title === `${marker}-task-a`, 'Create RPC returned the wrong task A.')
  assert(taskA.status === 'todo', 'Create RPC did not place task A in To Do.')
  assert(taskB.title === `${marker}-task-b`, 'Create RPC returned the wrong task B.')

  const [createdAssignees, createdLabels, createdActivities] = await Promise.all([
    clientA.from('task_assignees').select('member_id').eq('task_id', taskAId),
    clientA.from('task_labels').select('label_id').eq('task_id', taskAId),
    clientA
      .from('activities')
      .select('id,action_type,details')
      .eq('task_id', taskAId),
  ])

  assert(
    throwIfError(createdAssignees).length === 1 &&
      createdAssignees.data[0].member_id === memberAInitialId,
    'Create RPC did not atomically attach task A’s initial assignee.',
  )
  assert(
    throwIfError(createdLabels).length === 1 &&
      createdLabels.data[0].label_id === labelAInitialId,
    'Create RPC did not atomically attach task A’s initial label.',
  )
  assert(
    throwIfError(createdActivities).some(
      (activity) =>
        activity.action_type === 'create' && activity.details === 'Task was created',
    ),
    'Create RPC did not atomically append task A’s creation activity.',
  )

  const updateActivityDetails = `${marker}-updated-task-and-relations`
  const updatedTaskResult = await clientA
    .rpc('update_task_with_relations', {
      p_task_id: taskAId,
      p_title: `${marker}-task-a-updated`,
      p_description: `${marker}-description-a-updated`,
      p_status: 'in_progress',
      p_priority: 'high',
      p_due_date: '2026-07-31',
      p_replace_assignees: true,
      p_assignee_ids: [memberAReplacementId],
      p_replace_labels: true,
      p_label_ids: [labelAReplacementId],
      p_activity_drafts: [
        {
          action_type: 'edit',
          details: updateActivityDetails,
        },
      ],
    })
    .single()

  const updatedTask = throwIfError(updatedTaskResult)
  assert(updatedTask.id === taskAId, 'Update RPC returned a different task.')
  assert(
    updatedTask.title === `${marker}-task-a-updated` &&
      updatedTask.status === 'in_progress' &&
      updatedTask.priority === 'high' &&
      updatedTask.due_date === '2026-07-31',
    'Update RPC did not persist task A’s fields.',
  )

  const [updatedAssignees, updatedLabels, updatedActivities] = await Promise.all([
    clientA.from('task_assignees').select('member_id').eq('task_id', taskAId),
    clientA.from('task_labels').select('label_id').eq('task_id', taskAId),
    clientA
      .from('activities')
      .select('id,action_type,details')
      .eq('task_id', taskAId),
  ])

  assert(
    throwIfError(updatedAssignees).length === 1 &&
      updatedAssignees.data[0].member_id === memberAReplacementId,
    'Update RPC did not replace task A’s assignees.',
  )
  assert(
    throwIfError(updatedLabels).length === 1 &&
      updatedLabels.data[0].label_id === labelAReplacementId,
    'Update RPC did not replace task A’s labels.',
  )
  assert(
    throwIfError(updatedActivities).some(
      (activity) =>
        activity.action_type === 'edit' && activity.details === updateActivityDetails,
    ),
    'Update RPC did not atomically append task A’s activity draft.',
  )

  const commentContent = `${marker}-comment-created-through-rpc`
  const addedCommentResult = await clientA
    .rpc('add_comment_with_activity', {
      p_task_id: taskAId,
      p_member_id: memberAReplacementId,
      p_content: commentContent,
    })
    .single()
  const addedComment = throwIfError(addedCommentResult)

  assert(addedComment.task_id === taskAId, 'Comment RPC returned the wrong task.')
  assert(
    addedComment.member_id === memberAReplacementId &&
      addedComment.content === commentContent,
    'Comment RPC returned the wrong author or content.',
  )

  const [storedComments, allTaskActivities] = await Promise.all([
    clientA
      .from('comments')
      .select('id,task_id,member_id,content')
      .eq('task_id', taskAId),
    clientA
      .from('activities')
      .select('id,action_type,details')
      .eq('task_id', taskAId),
  ])
  const ownComments = throwIfError(storedComments)
  const ownActivities = throwIfError(allTaskActivities)

  assert(
    ownComments.length === 1 && ownComments[0].id === addedComment.id,
    'Comment RPC did not persist exactly one comment for task A.',
  )
  assert(
    ownActivities.some(
      (activity) =>
        activity.action_type === 'comment' &&
        activity.details.includes(commentContent.slice(0, 30)),
    ),
    'Comment RPC did not atomically append its activity.',
  )

  const [visibleToA, visibleToB] = await Promise.all([
    clientA.from('tasks').select('id,title').like('title', `${marker}%`),
    clientB.from('tasks').select('id,title').like('title', `${marker}%`),
  ])
  const tasksVisibleToA = throwIfError(visibleToA)
  const tasksVisibleToB = throwIfError(visibleToB)

  assert(
    tasksVisibleToA.length === 1 && tasksVisibleToA[0].id === taskAId,
    'User A could not read exactly its own task.',
  )
  assert(
    tasksVisibleToB.length === 1 && tasksVisibleToB[0].id === taskBId,
    'User B could not read exactly its own task.',
  )

  const crossTenantUpdate = await clientB
    .from('tasks')
    .update({ title: `${marker}-direct-tamper` })
    .eq('id', taskAId)
    .select('id')
  if (crossTenantUpdate.error) throw crossTenantUpdate.error
  assert(
    crossTenantUpdate.data.length === 0,
    'User B directly updated user A’s task.',
  )

  const crossTenantDelete = await clientB
    .from('tasks')
    .delete()
    .eq('id', taskAId)
    .select('id')
  if (crossTenantDelete.error) throw crossTenantDelete.error
  assert(
    crossTenantDelete.data.length === 0,
    'User B directly deleted user A’s task.',
  )

  const [crossRpcUpdate, crossRpcComment] = await Promise.all([
    clientB.rpc('update_task_with_relations', {
      p_task_id: taskAId,
      p_title: `${marker}-rpc-tamper`,
      p_description: `${marker}-rpc-tamper`,
      p_status: 'done',
      p_priority: 'high',
      p_due_date: null,
      p_replace_assignees: false,
      p_assignee_ids: [],
      p_replace_labels: false,
      p_label_ids: [],
      p_activity_drafts: [],
    }),
    clientB.rpc('add_comment_with_activity', {
      p_task_id: taskAId,
      p_member_id: null,
      p_content: `${marker}-cross-tenant-rpc-comment`,
    }),
  ])

  assert(crossRpcUpdate.error, 'User B updated user A’s task through the RPC.')
  assert(crossRpcComment.error, 'User B commented on user A’s task through the RPC.')

  const [crossAssignee, crossLabel, crossActivity] = await Promise.all([
    clientB
      .from('task_assignees')
      .insert({ task_id: taskAId, member_id: memberBId }),
    clientB.from('task_labels').insert({ task_id: taskAId, label_id: labelBId }),
    clientB.from('activities').insert({
      task_id: taskAId,
      action_type: 'comment',
      details: `${marker}-cross-activity`,
    }),
  ])

  assert(crossAssignee.error, 'User B attached a member to user A’s task.')
  assert(crossLabel.error, 'User B attached a label to user A’s task.')
  assert(crossActivity.error, 'User B appended activity to user A’s task.')

  const protectedActivity = ownActivities.find(
    (activity) => activity.action_type === 'create',
  )
  assert(protectedActivity, 'No RPC-generated activity was available for grant checks.')

  const [activityUpdate, activityDelete] = await Promise.all([
    clientA
      .from('activities')
      .update({ details: `${marker}-mutated` })
      .eq('id', protectedActivity.id),
    clientA.from('activities').delete().eq('id', protectedActivity.id),
  ])

  assert(activityUpdate.error, 'Authenticated clients can update activity rows.')
  assert(activityDelete.error, 'Authenticated clients can delete activity rows.')

  const [
    assigneesVisibleToB,
    labelsVisibleToB,
    commentsVisibleToB,
    activitiesVisibleToB,
    ownerReadback,
  ] = await Promise.all([
    clientB.from('task_assignees').select('*').eq('task_id', taskAId),
    clientB.from('task_labels').select('*').eq('task_id', taskAId),
    clientB.from('comments').select('*').eq('task_id', taskAId),
    clientB.from('activities').select('*').eq('task_id', taskAId),
    clientA.from('tasks').select('id,title,status').eq('id', taskAId).single(),
  ])

  for (const result of [
    assigneesVisibleToB,
    labelsVisibleToB,
    commentsVisibleToB,
    activitiesVisibleToB,
  ]) {
    const rows = throwIfError(result)
    assert(rows.length === 0, 'User B could read user A’s child rows.')
  }

  const finalTaskA = throwIfError(ownerReadback)
  assert(
    finalTaskA.title === `${marker}-task-a-updated` &&
      finalTaskA.status === 'in_progress',
    'User A’s task changed during the cross-tenant checks.',
  )
} catch (error) {
  testFailure = error
}

const cleanupFailures = []

const taskCleanupResults = await Promise.allSettled([
  ...(taskAId
    ? [
        clientA
          .from('tasks')
          .delete()
          .eq('id', taskAId)
          .select('id')
          .single(),
      ]
    : []),
  ...(taskBId
    ? [
        clientB
          .from('tasks')
          .delete()
          .eq('id', taskBId)
          .select('id')
          .single(),
      ]
    : []),
])
cleanupFailures.push(...collectSettledErrors(taskCleanupResults))

const metadataCleanupResults = await Promise.allSettled([
  ...[
    [clientA, 'members', memberAInitialId],
    [clientA, 'members', memberAReplacementId],
    [clientB, 'members', memberBId],
    [clientA, 'labels', labelAInitialId],
    [clientA, 'labels', labelAReplacementId],
    [clientB, 'labels', labelBId],
  ]
    .filter(([, , id]) => id)
    .map(([client, table, id]) =>
      client.from(table).delete().eq('id', id).select('id').single(),
    ),
])
cleanupFailures.push(...collectSettledErrors(metadataCleanupResults))

const signOutResults = await Promise.allSettled([
  clientA.auth.signOut(),
  clientB.auth.signOut(),
])
cleanupFailures.push(...collectSettledErrors(signOutResults))

if (testFailure && cleanupFailures.length) {
  throw new AggregateError(
    [testFailure, ...cleanupFailures],
    'Supabase RPC/RLS verification failed, and cleanup also reported failures.',
  )
}
if (testFailure) throw testFailure
if (cleanupFailures.length) {
  throw new AggregateError(
    cleanupFailures,
    'Supabase RPC/RLS checks passed, but temporary rows or sessions could not be cleaned up.',
  )
}

console.log(
  'Supabase RPC transactions, two-user RLS, tenant-safe child rows, privacy, and append-only activity grants verified.',
)
