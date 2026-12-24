import { Request, Response } from "express";
import { CommentRepository } from "../../DB/repository/comment.repository";
import { PostRepository } from "../../DB/repository/post.repository";
import { allowCommentsEnum, PostModel } from "../../DB/model/post.model";
import { CommentModel } from "../../DB/model/comment.model";
import { Types } from "mongoose";
import { postAvailability } from "../post/post.service";
import { ForbiddenException, Notfound } from "../../utils/response/error.response"
import { RoleEnum } from "../../DB/model/User.model";

const authorFields = "firstName lastName profileImage";

class CommentService {
    private commentModel=new CommentRepository(CommentModel)
    private postModel=new PostRepository(PostModel)
    constructor(){}

    private canEdit = (req: Request, createdBy?: Types.ObjectId | null): boolean => {
      if (!createdBy) return false;
      if (req.user?.role === RoleEnum.admin || req.user?.role === RoleEnum.superAdmin) return true;
      return createdBy.toString() === req.user?._id?.toString();
    }

    createComment = async (req: Request, res: Response): Promise<Response> => {
      const {postId}=req.params as unknown as {postId:Types.ObjectId}
      if(!Types.ObjectId.isValid(postId)){
        throw new Notfound("Invalid Post ID format")
      }
      const post =await this.postModel.findOne({filter:{_id:postId,allowComments:allowCommentsEnum.allow,$or:postAvailability(req)}})
      if(!post){
        throw new Notfound("Post not found")
      }

      const comment=await this.commentModel.create({data:{
        ...req.body,
        postId,
        createdBy:req.user?._id
      }})
      await comment.populate([{ path: "createdBy", select: authorFields }])

      return res.status(201).json(comment);
    };

    replyComment = async (req: Request, res: Response): Promise<Response> => {
      const { postId, commentId } = req.params as unknown as {
        postId: Types.ObjectId;
        commentId: Types.ObjectId;
      };

      const comment = await this.commentModel.findOne({
        filter: { _id: commentId, postId }
      });

      if (!comment) {
        throw new Notfound("comment not found");
      }

      // Check if the post allows comments
      const post = await this.postModel.findOne({
        filter: { _id: postId, allowComments: allowCommentsEnum.allow, $or: postAvailability(req) }
      });

      if (!post) {
        throw new Notfound("Post not found or comments not allowed");
      }

      const reply = await this.commentModel.create({
        data: {
          ...req.body,
          postId,
          commentId: commentId,
          createdBy: req.user?._id,
        }
      });
      await reply.populate([{ path: "createdBy", select: authorFields }])

      return res.status(201).json(reply);
    };

    updateComment = async (req: Request, res: Response): Promise<Response> => {
      const {  commentId } = req.params as unknown as {
        commentId: Types.ObjectId;
      };

      const comment = await this.commentModel.findOne({
        filter: { _id: commentId}
      });
      if (!comment) {
        throw new Notfound("comment not found");
      }
      if (!this.canEdit(req, comment.createdBy)) {
        throw new ForbiddenException("You are not authorized to edit this comment");
      }

      const updated = await this.commentModel.findOneAndUpdate({
        filter: { _id: commentId },
        update: { content: req.body.content },
        options: { new: true }
      });
      return res.status(200).json(updated);
    };

    freezeComment = async (req: Request, res: Response): Promise<Response> => {
      const {  commentId } = req.params as unknown as {
        commentId: Types.ObjectId;
      };

      const comment = await this.commentModel.findOne({
        filter: { _id: commentId }
      });
      if (!comment) {
        throw new Notfound("comment not found");
      }
      if (!this.canEdit(req, comment.createdBy)) {
        throw new ForbiddenException("You are not authorized to delete this comment");
      }

      const updated = await this.commentModel.findOneAndUpdate({
        filter: { _id: commentId },
        update: {
          freezedBy: req.user?._id as unknown as Types.ObjectId,
          freezedAt: new Date(),
          restoredAt: undefined,
          restoredBy: undefined
        },
        options: { new: true }
      });
      return res.status(200).json({
        success: true,
        message: "Comment freezed successfully",
        comment: updated
      });
    };

    hardDeleteComment = async (req: Request, res: Response): Promise<Response> => {
      const { postId, commentId } = req.params as unknown as {
        postId: Types.ObjectId;
        commentId: Types.ObjectId;
      };

      const comment = await this.commentModel.findOne({
        filter: { _id: commentId, postId }
      });
      if (!comment) {
        throw new Notfound("comment not found");
      }
      if (!this.canEdit(req, comment.createdBy)) {
        throw new ForbiddenException("You are not authorized to delete this comment");
      }

      await CommentModel.deleteMany({
        $or: [
          { _id: commentId },
          { commentId }
        ]
      });

      return res.status(200).json({
        success: true,
        message: "Comment deleted permanently"
      });
    };

    getCommentById = async (req: Request, res: Response): Promise<Response> => {
      const {  commentId } = req.params as unknown as {
        commentId: Types.ObjectId;
      };
      const comment = await this.commentModel.findOne({
        filter: { _id: commentId },
        options: { populate: [{ path: "createdBy", select: authorFields }] }
      });
      if (!comment) {
        throw new Notfound("comment not found");
      }
      return res.status(200).json(comment);
    };

    getCommentWithReply = async (req: Request, res: Response): Promise<Response> => {
      const {  commentId } = req.params as unknown as {
        commentId: Types.ObjectId;
      };
      const comment = await this.commentModel.findOne({
        filter: { _id: commentId },
        options: { populate: [{ path: "reply" ,populate:{path:"createdBy",select:authorFields}}] }
      });
      if (!comment) {
        throw new Notfound("comment not found");
      }
      return res.status(200).json(comment);
    };

}

export default new CommentService()
