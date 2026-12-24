
import {Server as HttpServer } from 'node:http'
import { Server } from 'socket.io';
import { decodeToken,TokenEnum } from '../../utils/security/token.security';
import {IAuthSocket} from './getway.interface';
import { ChatGateway } from '../chat/chat.gateway';
import { BadReauest } from '../../utils/response/error.response';

/** userId -> socket ids currently connected for that user */
export const connectedSocket =new Map<string,string[]>();
let io:undefined|Server=undefined

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const publicUser = (user:any) => ({
  _id:user?._id,
  firstName:user?.firstName,
  lastName:user?.lastName,
  profileImage:user?.profileImage
})

export const initializeIo=(httpServer:HttpServer)=>{


 io=new Server(httpServer,{
   cors:{
      origin:allowedOrigins.length?allowedOrigins:true,
      credentials:true
   }
})
 getIo().use(async(socket:IAuthSocket,next)=>{
   try{
 const {user,decoded}=
 await decodeToken({
   authorization :socket.handshake?.auth.authorization  || "" ,
   tokenType:TokenEnum.access
 })
 const usertaps=connectedSocket.get(user._id.toString())||[]
 const isFirstConnection = usertaps.length === 0;
 usertaps.push(socket.id)
 connectedSocket.set(user._id.toString(),usertaps)
 socket.credentials={user,decoded}
 // personal room, so the server can reach every tab of one user
 socket.join(user._id.toString())

 if (isFirstConnection) {
   getIo().emit("user_online", { 
     userId: user._id.toString(),
     user: publicUser(user)
   });
 }
 next()
   }catch(error:any){
   console.error("Socket auth failed:", error?.message);
   // reject the handshake instead of leaving it hanging
   next(new Error("authentication failed"))
 } 

})

// disconnection
function disconnection(socket:IAuthSocket){
    return   socket.on("disconnect", () => {
  const userId=socket.credentials?.user._id?.toString() as string
  if(!userId) return
  let reminingTabs=connectedSocket.get(userId)?.filter((tab:string)=>{
return tab!==socket.id
  })||[]
  if(reminingTabs?.length){
     connectedSocket.set(userId,reminingTabs)
  }
  else{
     connectedSocket.delete(userId)
     getIo().emit("user_offline", { 
       userId: userId,
       user: publicUser(socket.credentials?.user)
     });
  }
 });


}
const chatGateway:ChatGateway=new ChatGateway()
getIo().on('connection',(socket:IAuthSocket)=>{
  const userId=socket.credentials?.user._id?.toString()
  if(userId){
    // tell the new tab who is already here
    socket.emit("online_users",{users:[...connectedSocket.keys()]})
  }
  chatGateway.register(socket,getIo())
  disconnection(socket)
})



}
export const getIo=():Server=>{
if(!io) throw new BadReauest("Io not initialized")
return io

}
