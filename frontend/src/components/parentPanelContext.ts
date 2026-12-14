import { createContext, useContext } from 'react'

export const ParentPanelContext = createContext<typeof fetch | null>(null)
export function useParentPanelFetch() {
    const request = useContext(ParentPanelContext)
    if (!request) throw new Error('Föräldrapanelen måste låsas upp först.')
    return request
}
