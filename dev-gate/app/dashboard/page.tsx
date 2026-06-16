'use client'

import { useEffect, useState } from 'react'

interface AnalyticsData {
  summary: {
    total: string
    success: string
    rate_limited: string
    errors: string
    avg_response_ms: string
  }
  perKey: {
    name: string
    key_prefix: string
    request_count: string
    avg_response_ms: string | null
  }[]
  recent: {
    path: string
    method: string
    status_code: number
    response_time_ms: number
    created_at: string
    key_prefix: string
  }[]
}

export default function Dashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchData() {
      const res = await fetch('/api/analytics')
      if (res.ok) {
        const json = await res.json()
        setData(json)
      }
      setLoading(false)
    }

    fetchData() // initial load

    // poll every 3 seconds — our "real-time" mechanism
    const interval = setInterval(fetchData, 3000)

    return () => clearInterval(interval) // cleanup on unmount
  }, [])

  if (loading) return <div className="p-8">Loading...</div>
  if (!data) return <div className="p-8">Please log in</div>

  const { summary, perKey, recent } = data

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-8">
      <h1 className="text-2xl font-bold">DevGate Analytics</h1>
      <p className="text-sm text-gray-500">Last 1 hour · auto-refreshes every 3s</p>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card label="Total Requests" value={summary.total} />
        <Card label="Success (2xx)" value={summary.success} color="text-green-600" />
        <Card label="Rate Limited (429)" value={summary.rate_limited} color="text-yellow-600" />
        <Card label="Errors (5xx)" value={summary.errors} color="text-red-600" />
      </div>

      <Card label="Avg Response Time" value={`${summary.avg_response_ms || 0} ms`} />

      {/* Per-key table */}
      <div>
        <h2 className="text-lg font-semibold mb-3">API Keys</h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left border-b">
              <th className="py-2">Name</th>
              <th className="py-2">Prefix</th>
              <th className="py-2">Requests (1h)</th>
              <th className="py-2">Avg Response</th>
            </tr>
          </thead>
          <tbody>
            {perKey.map((k) => (
              <tr key={k.key_prefix} className="border-b">
                <td className="py-2">{k.name}</td>
                <td className="py-2 font-mono text-xs">{k.key_prefix}...</td>
                <td className="py-2">{k.request_count}</td>
                <td className="py-2">{k.avg_response_ms ? `${k.avg_response_ms} ms` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recent requests */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Recent Requests</h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left border-b">
              <th className="py-2">Time</th>
              <th className="py-2">Key</th>
              <th className="py-2">Method</th>
              <th className="py-2">Path</th>
              <th className="py-2">Status</th>
              <th className="py-2">Time (ms)</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((r, i) => (
              <tr key={i} className="border-b">
                <td className="py-2">{new Date(r.created_at).toLocaleTimeString()}</td>
                <td className="py-2 font-mono text-xs">{r.key_prefix}...</td>
                <td className="py-2">{r.method}</td>
                <td className="py-2 font-mono text-xs">{r.path}</td>
                <td className={`py-2 font-semibold ${statusColor(r.status_code)}`}>
                  {r.status_code}
                </td>
                <td className="py-2">{r.response_time_ms}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Card({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="border rounded-lg p-4">
      <p className="text-xs text-gray-500 uppercase">{label}</p>
      <p className={`text-2xl font-bold ${color || ''}`}>{value}</p>
    </div>
  )
}

function statusColor(status: number) {
  if (status < 300) return 'text-green-600'
  if (status === 429) return 'text-yellow-600'
  if (status >= 500) return 'text-red-600'
  return 'text-gray-600'
}