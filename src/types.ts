export interface Recording {
  timestamp: string
  user: string
  recording_id: string
  lead_id: string
  phone: string
  duration: number | null
  play_url: string
}

export interface RecordingsResponse {
  recordings: Recording[]
}
