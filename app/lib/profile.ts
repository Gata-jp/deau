export const PROFILE_PLACEHOLDER_BIRTHDATE = "1970-01-01";

type ProfileLike = {
  birthDate: Date;
  prefecture?: string | null;
  city?: string | null;
  nearestStationId: string | null;
};

export const profileCompletionSelect = {
  id: true,
  birthDate: true,
  prefecture: true,
  city: true,
  nearestStationId: true,
} as const;

export function isProfileComplete(profile: ProfileLike): boolean {
  const birthDate = profile.birthDate.toISOString().slice(0, 10);
  return Boolean(profile.prefecture?.trim()) && Boolean(profile.city?.trim()) && birthDate !== PROFILE_PLACEHOLDER_BIRTHDATE;
}
