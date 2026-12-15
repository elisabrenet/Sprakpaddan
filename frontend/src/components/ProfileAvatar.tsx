const avatarViewBoxes: Record<string, string> = {
  frog: '16 237 256 256',
  fox: '277 216 256 256',
  cat: '544 229 256 256',
  bear: '806 231 256 256',
  owl: '1071 234 256 256',
}

type Props = { code: string; label?: string; className?: string }

function ProfileAvatar({ code, label, className = '' }: Props) {
  return (
    <svg className={`profile-avatar ${className}`} viewBox={avatarViewBoxes[code] ?? avatarViewBoxes.frog}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      focusable="false">
      <image href="/img/selectprofile.png" width="1344" height="756" />
    </svg>
  )
}

export default ProfileAvatar
