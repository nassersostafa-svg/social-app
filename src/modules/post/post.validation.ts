import {z}from 'zod'
import { allowCommentsEnum, availabilityEnum } from '../../DB/model/post.model'

const postBody = {
    content:z.string().min(2).max(50000).optional(),
    attachments:z.array(z.any()).max(2).optional(),
    availability:z.enum(availabilityEnum).default(availabilityEnum.public),
    allowComments:z.enum(allowCommentsEnum).default(allowCommentsEnum.allow),
    tags:z.array(z.string()).max(10).optional()
}

export const createPost={
    body:z.strictObject(postBody).superRefine((data,ctx)=>{
         if(!data.attachments?.length && !data.content){
            ctx.addIssue({
                code:"custom",
                path:['content'],
                message:"Post must have either content or attachments"
            })
         }
         if(data.tags?.length && data.tags.length !== [...new Set(data.tags)].length){
            ctx.addIssue({
                code:"custom",
                path:["tags"],
                message:"duplicated tagged users"
            })
         }
    })
}

export const updatePost={
    params:z.strictObject({
        postId:z.string()
    }),
    body:z.strictObject({
        content:z.string().min(2).max(50000).optional(),
        availability:z.enum(availabilityEnum).optional(),
        allowComments:z.enum(allowCommentsEnum).optional(),
        tags:z.array(z.string()).max(10).optional()
    }).refine((data)=>Object.keys(data).length>0,{
        error:"Nothing to update"
    })
}

export const likePost={
    params:z.strictObject({
        postId:z.string()
    })
}

export const postIdParam={
    params:z.strictObject({
        postId:z.string()
    })
}

export const postListQuery={
    query:z.strictObject({
        page:z.coerce.number().int().min(1).optional(),
        size:z.coerce.number().int().min(1).max(50).optional(),
        userId:z.string().optional()
    })
}
