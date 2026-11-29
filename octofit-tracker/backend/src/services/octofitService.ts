import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

function record(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' ? input as Record<string, unknown> : {};
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  const body = record(input);
  if (!isObjectId(body.userId) || !isObjectId(body.teamId)) {
    throw httpError(400, 'A valid userId and teamId are required');
  }
  if (typeof body.type !== 'string' || body.type.trim() === '') {
    throw httpError(400, 'Activity type is required');
  }
  if (typeof body.minutes !== 'number' || !Number.isFinite(body.minutes) || body.minutes < 1) {
    throw httpError(400, 'Minutes must be a positive number');
  }

  const [user, team] = await Promise.all([
    User.findById(body.userId).lean(),
    Team.findById(body.teamId).lean(),
  ]);
  // Reject missing references before creating an activity with orphaned IDs.
  if (!user) throw httpError(404, 'User not found');
  if (!team) throw httpError(404, 'Team not found');

  try {
    return await Activity.create({
      user: user._id,
      team: team._id,
      type: body.type.trim(),
      minutes: body.minutes,
      points: body.minutes,
      occurredAt: new Date(),
    });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) throw httpError(400, error.message);
    throw error;
  }
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  const body = record(input);
  if (typeof body.name !== 'string' || body.name.trim() === '') {
    throw httpError(400, 'Team name is required');
  }
  if (typeof body.mascot !== 'string' || body.mascot.trim() === '') {
    throw httpError(400, 'Team mascot is required');
  }

  const members = body.members ?? [];
  if (!Array.isArray(members) || members.some((member) => !isObjectId(member))) {
    throw httpError(400, 'Team members must contain valid user IDs');
  }

  try {
    return await Team.create({
      name: body.name.trim(),
      mascot: body.mascot.trim(),
      members,
    });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) throw httpError(400, error.message);
    throw error;
  }
}

export async function getLeaderboard() {
  const [teams, activities] = await Promise.all([
    Team.find().lean(),
    Activity.find().lean(),
  ]);
  const totals = new Map<string, number>();
  for (const activity of activities) {
    const teamId = activity.team.toString();
    totals.set(teamId, (totals.get(teamId) ?? 0) + activity.points);
  }

  return teams
    .map((team) => ({
      teamName: team.name,
      totalPoints: totals.get(team._id.toString()) ?? 0,
    }))
    .sort((a, b) => b.totalPoints - a.totalPoints || a.teamName.localeCompare(b.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) throw httpError(404, 'User not found');

  const [workouts, recentActivity] = await Promise.all([
    Workout.find().lean(),
    Activity.find({ user: user._id }).sort({ occurredAt: -1 }).limit(1).lean(),
  ]);
  const activityFocus = recentActivity[0]?.type;
  const focus = user.fitnessGoal ?? activityFocus;
  const focusMap: Record<string, string[]> = {
    endurance: ['endurance', 'run', 'cycle'],
    strength: ['strength'],
    mobility: ['mobility'],
  };
  const acceptedFocuses = focusMap[focus] ?? [focus];
  const matching = workouts.filter((workout) => acceptedFocuses.includes(workout.focus));
  const remainder = workouts.filter((workout) => !acceptedFocuses.includes(workout.focus));
  const ordered = [...matching, ...remainder];

  return ordered.map((workout, index) => ({
    ...workout,
    reason: index === 0
      ? `Matches ${workout.focus} based on ${activityFocus ? `recent ${activityFocus} activity` : `${user.fitnessGoal} goal`}`
      : `Supports ${workout.focus} training`,
  }));
}

export { User };
