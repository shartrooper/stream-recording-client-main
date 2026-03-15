import { useState, useEffect, useReducer } from 'preact/hooks'
import type { Recording, RecordingsResponse } from './types'
import './app.css'

interface ApiErrorResponse {
  error: string
}

// Filter state and reducer
type FilterState = {
  recordingId: string
  startDate: string  // 'YYYY-MM-DD HH:MM:SS' or ''
  endDate: string    // 'YYYY-MM-DD HH:MM:SS' or ''
}

type FilterAction =
  | { type: 'SET_RECORDING_ID'; payload: string }
  | { type: 'SET_DATE_RANGE'; payload: { start: string; end: string } }
  | { type: 'CLEAR_RECORDING_ID' }
  | { type: 'CLEAR_DATE_RANGE' }
  | { type: 'CLEAR_ALL' }
  | { type: 'INIT_FROM_URL'; payload: FilterState }

const initialFilterState: FilterState = {
  recordingId: '',
  startDate: '',
  endDate: '',
}

function filterReducer(state: FilterState, action: FilterAction): FilterState {
  switch (action.type) {
    case 'SET_RECORDING_ID':
      return { recordingId: action.payload, startDate: '', endDate: '' }
    case 'SET_DATE_RANGE':
      if (state.recordingId) return state
      return { ...state, startDate: action.payload.start, endDate: action.payload.end }
    case 'CLEAR_RECORDING_ID':
      return { ...state, recordingId: '' }
    case 'CLEAR_DATE_RANGE':
      return { ...state, startDate: '', endDate: '' }
    case 'CLEAR_ALL':
      return initialFilterState
    case 'INIT_FROM_URL':
      if (action.payload.recordingId) {
        return { recordingId: action.payload.recordingId, startDate: '', endDate: '' }
      }
      return action.payload
    default:
      return state
  }
}

// Helper: convert datetime-local to API format (YYYY-MM-DD HH:MM:SS)
const toApiDateFormat = (datetimeLocal: string): string => {
  if (!datetimeLocal) return ''
  return datetimeLocal.replace('T', ' ') + ':00'
}

// Helper: convert API format to datetime-local (YYYY-MM-DDTHH:MM)
const toDatetimeLocal = (apiDate: string): string => {
  if (!apiDate) return ''
  return apiDate.slice(0, 16).replace(' ', 'T')
}

export function App() {
  const [phoneNumber, setPhoneNumber] = useState('')
  const [leadId, setLeadId] = useState('')
  const [recordings, setRecordings] = useState<Recording[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [audioErrors, setAudioErrors] = useState<Record<string, string>>({})
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({})
  const [loadingAudio, setLoadingAudio] = useState<Record<string, boolean>>({})
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest')
  const [formExpanded, setFormExpanded] = useState(false)
  const [filters, dispatch] = useReducer(filterReducer, initialFilterState)
  const [filterRecordingIdInput, setFilterRecordingIdInput] = useState('')
  const [filterStartInput, setFilterStartInput] = useState('')
  const [filterEndInput, setFilterEndInput] = useState('')
  const [filterExpanded, setFilterExpanded] = useState(false)
  const [embedMode, setEmbedMode] = useState(false)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme')
      return (saved as 'dark' | 'light') || 'dark'
    }
    return 'dark'
  })

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    localStorage.setItem('theme', theme)
  }, [theme])

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark')
  }

  const performSearch = async (phone: string, lead: string) => {
    const cleanPhone = phone.trim()
    const cleanLeadId = lead.trim()

    if (!cleanPhone && !cleanLeadId) {
      setError('Please enter at least a phone number or lead ID')
      return
    }

    // Validation
    if (cleanPhone) {
      const phoneRegex = /^\+?[\d\s\-()]{7,20}$/
      if (!phoneRegex.test(cleanPhone)) {
        setError('Invalid phone number format. Use digits, spaces, dashes, or ( )')
        return
      }
    }

    if (cleanLeadId) {
      const leadIdRegex = /^\d+$/
      if (!leadIdRegex.test(cleanLeadId)) {
        setError('Lead ID must contain only numbers')
        return
      }
    }

    setLoading(true)
    setError(null)
    setRecordings([])
    setAudioErrors({})
    
    // Revoke old blob URLs to prevent memory leaks
    Object.values(blobUrls).forEach(url => URL.revokeObjectURL(url))
    setBlobUrls({})
    setLoadingAudio({})

    try {
      const params = new URLSearchParams()
      if (cleanPhone) {
        params.append('phone', cleanPhone)
      }
      if (cleanLeadId) {
        params.append('lead_id', cleanLeadId)
      }

      const apiUrl = import.meta.env.VITE_RECORDINGS_API_URL
      const url = `${apiUrl}?${params.toString()}`
      
      const response = await fetch(url)
      
      if (!response.ok) {
        // Try to parse error JSON
        try {
          const errorData: ApiErrorResponse = await response.json()
          throw new Error(errorData.error || `Request failed with status ${response.status}`)
        } catch (parseError) {
          if (parseError instanceof Error && parseError.message !== `Request failed with status ${response.status}`) {
            throw parseError
          }
          throw new Error(`Failed to fetch recordings: ${response.statusText}`)
        }
      }

      const data: RecordingsResponse[] = await response.json()
      
      // Flatten nested recordings arrays
      const allRecordings = data.flatMap(item => item.recordings || [])
      
      setRecordings(allRecordings)
      
      if (allRecordings.length === 0) {
        setError('No recordings found')
      }

      // Clear inputs after search
      setPhoneNumber('')
      setLeadId('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while fetching recordings')
    } finally {
      setLoading(false)
    }
  }

  // URL param lookup on mount (search + filters + embed)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const urlPhone = urlParams.get('phone') || ''
    const urlLeadId = urlParams.get('lead_id') || ''
    
    // Check for embed mode
    const isEmbed = urlParams.get('embed') === 'true'
    setEmbedMode(isEmbed)
    
    // Initialize filters from URL
    const urlRecordingId = urlParams.get('recording_id') || ''
    const urlStartDate = urlParams.get('start_date') || ''
    const urlEndDate = urlParams.get('end_date') || ''
    
    if (urlRecordingId || urlStartDate || urlEndDate) {
      dispatch({
        type: 'INIT_FROM_URL',
        payload: { recordingId: urlRecordingId, startDate: urlStartDate, endDate: urlEndDate }
      })
      // Sync inputs with URL values
      setFilterRecordingIdInput(urlRecordingId)
      setFilterStartInput(toDatetimeLocal(urlStartDate))
      setFilterEndInput(toDatetimeLocal(urlEndDate))
    }
    
    if (urlPhone || urlLeadId) {
      performSearch(urlPhone, urlLeadId)
    }
  }, [])

  // Sync filter state → URL
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    
    // Update filter params
    filters.recordingId ? urlParams.set('recording_id', filters.recordingId) : urlParams.delete('recording_id')
    filters.startDate ? urlParams.set('start_date', filters.startDate) : urlParams.delete('start_date')
    filters.endDate ? urlParams.set('end_date', filters.endDate) : urlParams.delete('end_date')
    
    const newUrl = urlParams.toString() ? `?${urlParams.toString()}` : window.location.pathname
    window.history.replaceState({}, '', newUrl)
  }, [filters])

  const handleSearch = async (e: Event) => {
    e.preventDefault()
    
    // Clear URL params when using the form
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname)
    }
    
    await performSearch(phoneNumber, leadId)
  }

  const handleAudioError = async (recordingId: string, playUrl: string) => {
    // Try to fetch the URL to get a more specific error
    try {
      const response = await fetch(playUrl, { method: 'HEAD' })
      if (response.status === 401 || response.status === 403) {
        setAudioErrors(prev => ({ ...prev, [recordingId]: 'Unauthorized: Access link may have expired. Please search again.' }))
      } else if (!response.ok) {
        setAudioErrors(prev => ({ ...prev, [recordingId]: `Failed to load audio (${response.status})` }))
      }
    } catch {
      setAudioErrors(prev => ({ ...prev, [recordingId]: 'Failed to load audio file' }))
    }
  }

  const loadAudio = async (recordingId: string, playUrl: string) => {
    if (blobUrls[recordingId] || loadingAudio[recordingId]) return

    setLoadingAudio(prev => ({ ...prev, [recordingId]: true }))
    setAudioErrors(prev => {
      const newErrors = { ...prev }
      delete newErrors[recordingId]
      return newErrors
    })

    try {
      const response = await fetch(playUrl)
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('Access link expired or unauthorized. Please search again.')
        }
        throw new Error(`Failed to fetch audio (${response.status})`)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      setBlobUrls(prev => ({ ...prev, [recordingId]: url }))
    } catch (err) {
      setAudioErrors(prev => ({ 
        ...prev, 
        [recordingId]: err instanceof Error ? err.message : 'An error occurred while loading audio' 
      }))
    } finally {
      setLoadingAudio(prev => ({ ...prev, [recordingId]: false }))
    }
  }

  const sortedRecordings = [...recordings].sort((a, b) => {
    const dateA = new Date(a.timestamp).getTime()
    const dateB = new Date(b.timestamp).getTime()
    return sortOrder === 'newest' ? dateB - dateA : dateA - dateB
  })

  // Apply filters
  const filteredRecordings = sortedRecordings.filter(rec => {
    // Recording ID takes priority
    if (filters.recordingId) {
      return rec.recording_id === filters.recordingId
    }
    
    // Date range filter
    if (filters.startDate || filters.endDate) {
      const recDate = new Date(rec.timestamp).getTime()
      const start = filters.startDate ? new Date(filters.startDate).getTime() : -Infinity
      const end = filters.endDate ? new Date(filters.endDate).getTime() : Infinity
      return recDate >= start && recDate <= end
    }
    
    return true
  })

  const hasActiveFilter = filters.recordingId || filters.startDate || filters.endDate

  const applyRecordingIdFilter = () => {
    if (filterRecordingIdInput.trim()) {
      dispatch({ type: 'SET_RECORDING_ID', payload: filterRecordingIdInput.trim() })
    }
  }

  const applyDateRangeFilter = () => {
    const start = toApiDateFormat(filterStartInput)
    const end = toApiDateFormat(filterEndInput)
    if (start || end) {
      dispatch({ type: 'SET_DATE_RANGE', payload: { start, end } })
    }
  }

  const clearRecordingIdFilter = () => {
    setFilterRecordingIdInput('')
    dispatch({ type: 'CLEAR_RECORDING_ID' })
  }

  const clearDateRangeFilter = () => {
    setFilterStartInput('')
    setFilterEndInput('')
    dispatch({ type: 'CLEAR_DATE_RANGE' })
  }

  const clearAllFilters = () => {
    setFilterRecordingIdInput('')
    setFilterStartInput('')
    setFilterEndInput('')
    dispatch({ type: 'CLEAR_ALL' })
  }

  const formatTimestamp = (timestamp: string) => {
    try {
      const date = new Date(timestamp)
      return date.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    } catch {
      return timestamp
    }
  }

  return (
    <div class={`app ${embedMode ? 'embed-mode' : ''}`}>
      {!embedMode && (
        <>
          <header class="header">
            <h1>VICI Call Recordings Search</h1>
            <p>Search for recordings by phone number or lead ID</p>
            <button class="theme-toggle" onClick={toggleTheme} type="button">
              {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
            </button>
          </header>

          <div class="search-form-container">
        <button 
          type="button" 
          class={`form-toggle ${formExpanded ? 'expanded' : ''}`}
          onClick={() => setFormExpanded(!formExpanded)}
        >
          <span class={`toggle-icon ${formExpanded ? 'expanded' : ''}`}>▶</span>
          {formExpanded ? 'Hide Search Form' : 'Show Search Form'}
        </button>
        
        {formExpanded && (
          <form class="search-form" onSubmit={handleSearch}>
            <div class="form-group">
              <label for="phone">Phone Number</label>
              <input
                id="phone"
                type="text"
                value={phoneNumber}
                onInput={(e) => {
                  const val = (e.target as HTMLInputElement).value
                  // Allow digits, spaces, dashes, parentheses, and leading plus
                  if (/^[\d\s\-()+]*$/.test(val)) {
                    setPhoneNumber(val)
                  }
                }}
                placeholder="e.g., 7034624407"
              />
            </div>

            <div class="form-group">
              <label for="leadId">Lead ID</label>
              <input
                id="leadId"
                type="number"
                value={leadId}
                onInput={(e) => {
                  const val = (e.target as HTMLInputElement).value
                  // Allow only digits
                  if (/^\d*$/.test(val)) {
                    setLeadId(val)
                  }
                }}
                placeholder="e.g., 62200949"
              />
            </div>

            <button type="submit" disabled={loading}>
              {loading ? 'Searching...' : 'Search Recordings'}
            </button>
          </form>
        )}
      </div>

      {error && (
        <div class="error-message">
          {error}
        </div>
      )}
        </>
      )}

      {recordings.length > 0 && (
        <div class="recordings-list">
          {!embedMode && (
            <>
              {/* Filter Widget */}
              <div class="filter-widget">
                <button 
                  type="button" 
                  class={`filter-toggle ${filterExpanded ? 'expanded' : ''}`}
                  onClick={() => setFilterExpanded(!filterExpanded)}
                >
                  <span class={`toggle-icon ${filterExpanded ? 'expanded' : ''}`}>▶</span>
                  <span>{filterExpanded ? 'Hide Filters' : 'Show Filters'}</span>
                  {hasActiveFilter && !filterExpanded && (
                    <span class="filter-badge">Active</span>
                  )}
                </button>

                {filterExpanded && (
                  <div class="filter-content">
                    <div class="filter-section">
                      <label class="filter-label">Filter by Recording ID:</label>
                      <div class="filter-row">
                        <input
                          type="text"
                          value={filterRecordingIdInput}
                          onInput={(e) => setFilterRecordingIdInput((e.target as HTMLInputElement).value)}
                          placeholder="Enter recording ID"
                          class="filter-input filter-input-id"
                        />
                        <button type="button" class="filter-btn apply" onClick={applyRecordingIdFilter}>
                          Apply
                        </button>
                        <button type="button" class="filter-btn clear" onClick={clearRecordingIdFilter}>
                          Clear
                        </button>
                      </div>
                      {filters.recordingId && (
                        <div class="filter-active">
                          Active: <code>{filters.recordingId}</code>
                        </div>
                      )}
                    </div>

                    <div class="filter-divider">
                      <span>OR</span>
                    </div>

                    <div class={`filter-section ${filters.recordingId ? 'disabled' : ''}`}>
                      <label class="filter-label">
                        Filter by Date Range:
                        {filters.recordingId && <span class="priority-note"> (Recording ID takes priority)</span>}
                      </label>
                      <div class="filter-row date-range">
                        <div class="date-input-group">
                          <label>From:</label>
                          <input
                            type="datetime-local"
                            value={filterStartInput}
                            onInput={(e) => setFilterStartInput((e.target as HTMLInputElement).value)}
                            disabled={!!filters.recordingId}
                            class="filter-input"
                          />
                        </div>
                        <div class="date-input-group">
                          <label>To:</label>
                          <input
                            type="datetime-local"
                            value={filterEndInput}
                            onInput={(e) => setFilterEndInput((e.target as HTMLInputElement).value)}
                            disabled={!!filters.recordingId}
                            class="filter-input"
                          />
                        </div>
                        <button 
                          type="button" 
                          class="filter-btn apply" 
                          onClick={applyDateRangeFilter}
                          disabled={!!filters.recordingId}
                        >
                          Apply
                        </button>
                        <button 
                          type="button" 
                          class="filter-btn clear" 
                          onClick={clearDateRangeFilter}
                          disabled={!!filters.recordingId}
                        >
                          Clear
                        </button>
                      </div>
                      {(filters.startDate || filters.endDate) && !filters.recordingId && (
                        <div class="filter-active">
                          Active: {filters.startDate || '∞'} → {filters.endDate || '∞'}
                        </div>
                      )}
                    </div>

                    {hasActiveFilter && (
                      <button type="button" class="filter-btn clear-all" onClick={clearAllFilters}>
                        Clear All Filters
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div class="recordings-header">
                <h2>
                  {hasActiveFilter 
                    ? `Showing ${filteredRecordings.length} of ${recordings.length} recording${recordings.length !== 1 ? 's' : ''}`
                    : `Found ${recordings.length} recording${recordings.length !== 1 ? 's' : ''}`
                  }
                </h2>
                <div class="sort-widget">
                  <label for="sort-order">Sort by:</label>
                  <select
                    id="sort-order"
                    value={sortOrder}
                    onChange={(e) => setSortOrder((e.target as HTMLSelectElement).value as 'newest' | 'oldest')}
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                </div>
              </div>

              {filteredRecordings.length === 0 && hasActiveFilter && (
                <div class="no-filter-results">
                  No recordings match the current filter criteria.
                </div>
              )}
            </>
          )}

          {filteredRecordings.map((recording) => (
            <div key={recording.recording_id} class="recording-card">
              <div class="audio-player-container">
                {audioErrors[recording.recording_id] ? (
                  <div class="audio-error">
                    {audioErrors[recording.recording_id]}
                  </div>
                ) : !blobUrls[recording.recording_id] ? (
                  <button 
                    class="load-audio-btn" 
                    onClick={() => loadAudio(recording.recording_id, recording.play_url)}
                    disabled={loadingAudio[recording.recording_id]}
                  >
                    {loadingAudio[recording.recording_id] ? 'Loading Audio...' : '▶ Load Recording'}
                  </button>
                ) : (
                  <audio 
                    controls 
                    src={blobUrls[recording.recording_id]} 
                    preload="none"
                    autoPlay
                    onError={() => handleAudioError(recording.recording_id, recording.play_url)}
                  >
                    Your browser does not support the audio element.
                  </audio>
                )}
              </div>
              <div class="recording-info">
                <div class="info-row">
                  <span class="label">Timestamp:</span>
                  <span class="value">{formatTimestamp(recording.timestamp)}</span>
                </div>
                <div class="info-row">
                  <span class="label">Recording ID:</span>
                  <span class="value">{recording.recording_id}</span>
                </div>
                <div class="info-row">
                  <span class="label">Phone:</span>
                  <span class="value">{recording.phone}</span>
                </div>
                <div class="info-row">
                  <span class="label">Lead ID:</span>
                  <span class="value">{recording.lead_id}</span>
                </div>
                <div class="info-row">
                  <span class="label">User:</span>
                  <span class="value">{recording.user}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
