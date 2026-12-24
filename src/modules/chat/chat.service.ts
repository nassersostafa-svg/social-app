import {  Request, Response } from "express";
import { IGetChatGroupParamsDto, IGetChatParamsDto, IGetChatQueryDto, IjoinRoomDto, ISayHiDto, ISendGroupMessageDto, ISendMessageDto, ITypingDto } from "./chat.dto";
import { ChatRepository } from "../../DB/repository/chat.repository";
import { CHatModel } from "../../DB/model/chat.model";
import { Types } from "mongoose";
import { BadReauest, Notfound } from "../../utils/response/error.response";
import { UserModel } from './../../DB/model/User.model';
import { UserRepository } from "../../DB/repository/user.reository";
import { FriendRequestModel } from "../../DB/model/friendRequest.model";
import { FriendRequestRepository } from "../../DB/repository/friendRequest.repository";
import { v4 as uuid } from "uuid";

const participantFields = "firstName lastName profileImage";
const messageAuthorFields = "firstName lastName profileImage";

export class ChatService{
    private chatModel:ChatRepository=new ChatRepository(CHatModel)
    private userModel:UserRepository=new UserRepository(UserModel)
    private friendRequestRepo:FriendRequestRepository=new FriendRequestRepository(FriendRequestModel)
constructor(){}
//Rest
getChat=async(req:Request,res:Response,):Promise<Response>=>{
    const {userId}=req.params as IGetChatParamsDto
    const {page,size}:IGetChatQueryDto=req.query
    if(!userId || !Types.ObjectId.isValid(userId)){
        throw new BadReauest("invalid user id")
    }
    const chat = await this.chatModel.findOneChat({
        filter:{
            participants:{
                $all:[req.user?._id as Types.ObjectId,
                    Types.ObjectId.createFromHexString(userId)]
            },
            group:{$exists:false}
        },
        options:{
            populate:[{path:"participants",select:participantFields}],

        },
        page:page?Number(page):1,
        size:size ? Number(size) : 50
        
        
      })
    if(!chat){
        // a conversation that has not started yet is not an error
        return res.status(200).json({
            message:"no chat yet",
            data:{chat:null}
        })
    }


    return res.status(200).json({
        message:"get chat",
        data:{chat}
    })

}
conversations=async(req:Request,res:Response):Promise<Response>=>{
    const chats=await this.chatModel.find({
        filter:{
            participants:{$in:[req.user?._id as Types.ObjectId]},
            group:{$exists:false}
        },
        options:{
            populate:[{path:"participants",select:participantFields}],
            sort:{updatedAt:-1},
            limit:50
        }
    })
    const conversations=chats.map((chat)=>{
        const lastMessage=chat.messages?.[chat.messages.length-1]||null
        return {
            _id:chat._id,
            participants:chat.participants,
            lastMessage:lastMessage?{content:lastMessage.content,createdBy:lastMessage.createdBy,createdAt:lastMessage.createdAt}:null,
            updatedAt:chat.updatedAt
        }
    })
    return res.status(200).json({
        message:"Done",
        data:{conversations}
    })
}
getChatgroup=async(req:Request,res:Response,):Promise<Response>=>{
    const {groupId}=req.params as IGetChatGroupParamsDto
    const {page,size}:IGetChatQueryDto=req.query 
    if(!groupId || !Types.ObjectId.isValid(groupId)){
        throw new BadReauest("invalid group id")
    }
    const chat = await this.chatModel.findOneChat({
        filter:{
          _id:Types.ObjectId.createFromHexString(groupId),
            participants:{
                $in:req.user?._id as Types.ObjectId
            },
            group:{$exists:true}
        },
        options:{
            populate:[{path:"messages.createdBy",select:messageAuthorFields}],

        },
        page:page?Number(page):1,
        size:size ? Number(size) : 50
        
        
      })
    if(!chat){
        throw new Notfound("chat not found")
    }


    return res.status(200).json({
        message:"get chat",
        data:{chat}
    })

}
createGroup = async (req: Request, res: Response): Promise<Response> => {
  const { group, participants }: any = req.body;

  const dbparticipants = participants.map((participant: string) =>
    Types.ObjectId.createFromHexString(participant)
  );

  const users = await this.userModel.find({
    filter: {
      _id: { $in: dbparticipants },
      friends: { $in: [req.user?._id as Types.ObjectId] }
    }
  });

  const validIds = users.map((u: any) => u._id.toString());

  const invalidParticipants = participants.filter(
    (p: string) => !validIds.includes(p)
  );

  if (invalidParticipants.length > 0) {
    return res.status(400).json({
      error: "invalid participants",
      invalidParticipants
    });
  }

  dbparticipants.push(req.user?._id as Types.ObjectId);

  const roomId = group.replaceAll(/\s+/g, "_") + "_" + uuid();

  const newGroup =
    (await this.chatModel.create({
      data: {
        createdBy: req.user?._id as Types.ObjectId,
        group,
        roomId,
        messages: [],
        participants: dbparticipants
      }
    }));

  if (!newGroup) {
    throw new BadReauest("fail to create group");
  }

  return res.status(201).json({
    message: "group created",
    data: { group: newGroup }
  });
};

sendMessage = async ({ content, sendTo, socket, io }: ISendMessageDto) => {
  try {
    const createdBy = socket.credentials?.user._id as Types.ObjectId;
    if (!content || !String(content).trim()) {
      throw new BadReauest("message content is required");
    }
    if (!Types.ObjectId.isValid(sendTo)) {
      throw new Notfound("invalid user id");
    }

    const targetUser = await this.userModel.findOne({
      filter: {
        _id: Types.ObjectId.createFromHexString(sendTo),
      },
    });

    if (!targetUser) throw new Notfound("invalid user id or you are not friend");

    const acceptedFriendship = await this.friendRequestRepo.findOne({
      filter: {
        acceptedAt: { $exists: true },
        $or: [
          { createdBy: createdBy, sendTo: Types.ObjectId.createFromHexString(sendTo) },
          { createdBy: Types.ObjectId.createFromHexString(sendTo), sendTo: createdBy },
        ],
      },
    });

    if (!acceptedFriendship) throw new Notfound("invalid user id or you are not friend");

    const message = {
      _id: new Types.ObjectId(),
      content: String(content).trim(),
      createdBy,
      createdAt: new Date(),
    };

    const chat = await this.chatModel.findOneAndUpdate({
      filter: {
        participants: {
          $all: [
            createdBy as Types.ObjectId,
            Types.ObjectId.createFromHexString(sendTo),
          ],
        },
        group: { $exists: false },
      },
      update: {
        $push: { messages: message },
      },
    });

    if (!chat) {
      const newChat = await this.chatModel.create({
        data: {
          createdBy,
          messages: [message],
          participants: [
            createdBy as Types.ObjectId,
            Types.ObjectId.createFromHexString(sendTo),
          ],
        },
      });

      if (!newChat) {
        throw new BadReauest("fail to create chat");
      }
    }

    const from = {
      _id: createdBy,
      firstName: socket.credentials?.user.firstName,
      lastName: socket.credentials?.user.lastName,
      profileImage: socket.credentials?.user.profileImage,
    };
    const payload = { _id: message._id, content: message.content, createdAt: message.createdAt, from };

    // the sender sees the saved message on every tab, the recipient gets it live
    io?.to(createdBy.toString()).emit("successMessage", payload);
    io?.to(sendTo).emit("newMessage", payload);

    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return socket.emit("custom_error", { message });
  }
};
joinRoom = async ({  roomId,socket, io }: IjoinRoomDto) => {
  try {

    const chat=await this.chatModel.findOne({
      filter:{
        roomId,group:{$exists:true},
        participants:{$in:socket.credentials?.user._id as Types.ObjectId}
      }
    })
    if(!chat) throw new Notfound("invalid room id or you are not member in this room")
      socket.join(chat.roomId as string)
      return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    socket.emit("custom_error", { message });
    return false;
  }
};

sayHi = ({ message, socket, callback, io }: ISayHiDto) => {
  try {
    if (callback) {
      callback("BE To FE");
    }
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    socket.emit("custom_error", { message });
    return false;
  }
}
sendGroupMessage = async ({ content, groupId, socket, io }: ISendGroupMessageDto) => {
  try {
  const createdBy=socket.credentials?.user._id as Types.ObjectId
    const chat = await this.chatModel.findOneAndUpdate({
      filter: {
        _id:Types.ObjectId.createFromHexString(groupId),
        participants: {
         $in:createdBy as Types.ObjectId
      
        },
        group: { $exists: true },
      },
      update: {
        $push: {
          messages: {
            _id:new Types.ObjectId(),
            content,
            createdBy,
            createdAt:new Date()
          },
        },
      },
    });

    if (!chat) {
      throw new BadReauest("fail to find match room")
    }
    const lastMessage=chat.messages?.[chat.messages.length-1]
    const payload={_id:lastMessage?._id,content,createdAt:lastMessage?.createdAt||new Date(),groupId,from:{
      _id:createdBy,
      firstName:socket.credentials?.user.firstName,
      lastName:socket.credentials?.user.lastName,
      profileImage:socket.credentials?.user.profileImage
    }}
    io?.to(chat.roomId as string).emit("newMessage",payload)

    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return socket.emit("custom_error", { message });
  }
};

handleTyping = ({ chatId, isTyping, socket, io }: ITypingDto) => {
  try {
    const userId = socket.credentials?.user._id?.toString();
    const userName = `${socket.credentials?.user.firstName} ${socket.credentials?.user.lastName}`;

    if (!userId) {
      throw new BadReauest("User not authenticated");
    }

    const payload = {
      chatId,
      userId,
      userName,
      isTyping,
      user: {
        _id: socket.credentials?.user._id,
        firstName: socket.credentials?.user.firstName,
        lastName: socket.credentials?.user.lastName,
        profileImage: socket.credentials?.user.profileImage
      }
    };

    // chatId is the other person's user id: only they need to know
    if (chatId && Types.ObjectId.isValid(chatId)) {
      io?.to(chatId).emit("typing_status", payload);
    } else {
      socket.broadcast.emit("typing_status", payload);
    }

    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return socket.emit("custom_error", { message });
  }
};



}
