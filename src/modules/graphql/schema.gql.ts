import {
   GraphQLBoolean,
   GraphQLID,
   GraphQLInt,
   GraphQLList,
   GraphQLNonNull,
   GraphQLObjectType,
   GraphQLSchema,
   GraphQLString
} from 'graphql'
import { Types, type Model } from 'mongoose'
import { UserModel } from '../../DB/model/User.model'
import { PostModel, allowCommentsEnum } from '../../DB/model/post.model'
import { CommentModel } from '../../DB/model/comment.model'

// The models are registered once and reused, which mongoose types as a union.
const Users = UserModel as Model<any>
const Posts = PostModel as Model<any>
const Comments = CommentModel as Model<any>
import { availabilityFilter } from '../post/post.service'
import type { IGraphqlContext } from './context'

const authorFields = 'firstName lastName profileImage'

const requireUser = (ctx: IGraphqlContext) => {
   if (!ctx.user) throw new Error('Not authenticated: send a bearer access token')
   return ctx.user
}

const UserType: GraphQLObjectType = new GraphQLObjectType({
   name: 'User',
   description: 'A public user profile',
   fields: () => ({
      id: { type: new GraphQLNonNull(GraphQLID), resolve: (user: any) => String(user._id) },
      firstName: { type: GraphQLString },
      lastName: { type: GraphQLString },
      username: { type: GraphQLString },
      email: { type: GraphQLString },
      profileImage: { type: GraphQLString },
      createdAt: { type: GraphQLString, resolve: (user: any) => user.createdAt?.toISOString?.() ?? null },
   }),
})

const CommentType: GraphQLObjectType = new GraphQLObjectType({
   name: 'Comment',
   description: 'A comment on a post',
   fields: () => ({
      id: { type: new GraphQLNonNull(GraphQLID), resolve: (comment: any) => String(comment._id) },
      content: { type: GraphQLString },
      createdAt: { type: GraphQLString, resolve: (comment: any) => comment.createdAt?.toISOString?.() ?? null },
      author: {
         type: UserType,
         resolve: async (comment: any) => {
            if (comment.createdBy?.firstName) return comment.createdBy
            if (!comment.createdBy) return null
            return Users.findById(comment.createdBy).select(authorFields)
         },
      },
   }),
})

const PostType: GraphQLObjectType = new GraphQLObjectType({
   name: 'Post',
   description: 'A post with its author, likes and comments',
   fields: () => ({
      id: { type: new GraphQLNonNull(GraphQLID), resolve: (post: any) => String(post._id) },
      content: { type: GraphQLString },
      attachements: { type: new GraphQLList(GraphQLString) },
      availability: { type: GraphQLString },
      allowComments: { type: GraphQLString },
      createdAt: { type: GraphQLString, resolve: (post: any) => post.createdAt?.toISOString?.() ?? null },
      author: {
         type: UserType,
         resolve: async (post: any) => {
            if (post.createdBy?.firstName) return post.createdBy
            if (!post.createdBy) return null
            return Users.findById(post.createdBy).select(authorFields)
         },
      },
      likeCount: { type: new GraphQLNonNull(GraphQLInt), resolve: (post: any) => post.likes?.length ?? 0 },
      likedByMe: {
         type: new GraphQLNonNull(GraphQLBoolean),
         resolve: (post: any, _args: unknown, ctx: IGraphqlContext) =>
            Boolean(post.likes?.some((id: Types.ObjectId) => id.toString() === ctx.user?._id?.toString())),
      },
      commentCount: {
         type: new GraphQLNonNull(GraphQLInt),
         resolve: async (post: any) => Comments.countDocuments({ postId: post._id, commentId: { $exists: false } }),
      },
      comments: {
         type: new GraphQLList(CommentType),
         args: { limit: { type: GraphQLInt, defaultValue: 20 } },
         resolve: async (post: any, args: { limit: number }) =>
            Comments.find({ postId: post._id, commentId: { $exists: false }, freezedAt: { $exists: false } })
               .sort({ createdAt: 1 })
               .limit(Math.min(Math.max(args.limit, 1), 100))
               .populate({ path: 'createdBy', select: authorFields }),
      },
   }),
})

const visiblePosts = (userId: Types.ObjectId) => ({
   freezedAt: { $exists: false },
   $or: availabilityFilter(userId),
})

export const schema = new GraphQLSchema({
   query: new GraphQLObjectType({
      name: 'Query',
      fields: {
         me: {
            type: UserType,
            description: 'The signed in user',
            resolve: (_parent, _args, ctx: IGraphqlContext) => requireUser(ctx),
         },
         user: {
            type: UserType,
            args: { id: { type: new GraphQLNonNull(GraphQLID) } },
            resolve: async (_parent, args: { id: string }, ctx: IGraphqlContext) => {
               requireUser(ctx)
               if (!Types.ObjectId.isValid(args.id)) throw new Error('Invalid user id')
               const user = await Users.findById(args.id).select(authorFields + ' email createdAt')
               if (!user) throw new Error('User not found')
               return user
            },
         },
         users: {
            type: new GraphQLList(UserType),
            args: { limit: { type: GraphQLInt, defaultValue: 20 } },
            resolve: async (_parent, args: { limit: number }, ctx: IGraphqlContext) => {
               requireUser(ctx)
               return Users.find({ _id: { $ne: ctx.user?._id } })
                  .select(authorFields + ' email createdAt')
                  .limit(Math.min(Math.max(args.limit, 1), 50))
            },
         },
         posts: {
            type: new GraphQLList(PostType),
            args: {
               page: { type: GraphQLInt, defaultValue: 1 },
               size: { type: GraphQLInt, defaultValue: 10 },
               userId: { type: GraphQLID },
            },
            resolve: async (_parent, args: { page: number; size: number; userId?: string }, ctx: IGraphqlContext) => {
               const me = requireUser(ctx)
               const size = Math.min(Math.max(args.size, 1), 50)
               const page = Math.max(args.page, 1)
               const filter: Record<string, unknown> = visiblePosts(me._id)
               if (args.userId) {
                  if (!Types.ObjectId.isValid(args.userId)) throw new Error('Invalid user id')
                  filter.createdBy = new Types.ObjectId(args.userId)
               }
               return Posts.find(filter)
                  .sort({ createdAt: -1 })
                  .skip((page - 1) * size)
                  .limit(size)
                  .populate({ path: 'createdBy', select: authorFields })
            },
         },
         post: {
            type: PostType,
            args: { id: { type: new GraphQLNonNull(GraphQLID) } },
            resolve: async (_parent, args: { id: string }, ctx: IGraphqlContext) => {
               const me = requireUser(ctx)
               if (!Types.ObjectId.isValid(args.id)) throw new Error('Invalid post id')
               const post = await Posts.findOne({ _id: args.id, ...visiblePosts(me._id) })
                  .populate({ path: 'createdBy', select: authorFields })
               if (!post) throw new Error('Post not found')
               return post
            },
         },
      },
   }),
   mutation: new GraphQLObjectType({
      name: 'Mutation',
      fields: {
         createPost: {
            type: PostType,
            args: {
               content: { type: new GraphQLNonNull(GraphQLString) },
               attachements: { type: new GraphQLList(GraphQLString) },
            },
            resolve: async (_parent, args: { content: string; attachements?: string[] }, ctx: IGraphqlContext) => {
               const me = requireUser(ctx)
               const content = args.content.trim()
               if (content.length < 2) throw new Error('Post content is too short')
               const post = await Posts.create({
                  content,
                  attachements: (args.attachements ?? []).slice(0, 2),
                  createdBy: me._id,
               })
               return post.populate({ path: 'createdBy', select: authorFields })
            },
         },
         likePost: {
            type: PostType,
            args: { id: { type: new GraphQLNonNull(GraphQLID) } },
            resolve: async (_parent, args: { id: string }, ctx: IGraphqlContext) => {
               const me = requireUser(ctx)
               if (!Types.ObjectId.isValid(args.id)) throw new Error('Invalid post id')
               const post = await Posts.findOne({ _id: args.id, ...visiblePosts(me._id) })
               if (!post) throw new Error('Post not found')
               const liked = post.likes?.some((id: Types.ObjectId) => id.toString() === me._id.toString())
               const updated = await Posts.findByIdAndUpdate(
                  args.id,
                  liked ? { $pull: { likes: me._id } } : { $addToSet: { likes: me._id } },
                  { new: true },
               )
               return updated?.populate({ path: 'createdBy', select: authorFields })
            },
         },
         addComment: {
            type: CommentType,
            args: {
               postId: { type: new GraphQLNonNull(GraphQLID) },
               content: { type: new GraphQLNonNull(GraphQLString) },
            },
            resolve: async (_parent, args: { postId: string; content: string }, ctx: IGraphqlContext) => {
               const me = requireUser(ctx)
               if (!Types.ObjectId.isValid(args.postId)) throw new Error('Invalid post id')
               const post = await Posts.findOne({ _id: args.postId, ...visiblePosts(me._id) })
               if (!post) throw new Error('Post not found')
               if (post.allowComments !== allowCommentsEnum.allow) throw new Error('Comments are closed on this post')
               const content = args.content.trim()
               if (content.length < 2) throw new Error('Comment is too short')
               return Comments.create({ postId: post._id, content, createdBy: me._id })
            },
         },
      },
   }),
})
