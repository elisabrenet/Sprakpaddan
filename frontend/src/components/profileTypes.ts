export type ChildProfile = { id: number; nickname: string; avatar: string }
export type Avatar = { code: string; name: string }
export type SelectedChild = ChildProfile & { avatarName: string }
