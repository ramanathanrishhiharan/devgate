import { NextRequest } from 'next/server'
import { verifyToken, TokenPayload } from './auth'

export async function getCurrentUser(req:NextRequest):Promise<TokenPayload|null>{
    try{
        const token = req.cookies.get('token')?.value
        

        if (!token){
            return null
        }

        const payload =await verifyToken(token)
        return payload 

    }catch{
        return null 

    }
        
    
}