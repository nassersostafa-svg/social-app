import { Request, Response } from "express";
import { PostRepository } from "../../DB/repository/post.repository";
import { availabilityEnum, PostModel } from "../../DB/model/post.model";
import { UserRepository } from "../../DB/repository/user.reository";
import { RoleEnum, UserModel } from "../../DB/model/User.model";
import { ForbiddenException, Notfound } from "../../utils/response/error.response";
import { Types } from "mongoose";
import { CommentModel } from "../../DB/model/comment.model";
import { storedPath } from "../../utils/multer/cloud.multer";

const authorFields = "firstName lastName profileImage";

export const availabilityFilter = (userId?: Types.ObjectId) => {
  return [
    {availability:availabilityEnum.public},
    {availability:availabilityEnum.friends,createdBy:userId},
    {availability:availabilityEnum.onlyMe,createdBy:userId},
    {availability:availabilityEnum.onlyMe,createdBy:userId,tags:{$in:[userId]}}
  ]
}

export const postAvailability = (req: Request) => availabilityFilter(req.user?._id)

const isOwnerOrAdmin = (req: Request, owner?: Types.ObjectId | null): boolean => {
  if (!owner) return false;
  if (req.user?.role === RoleEnum.admin || req.user?.role === RoleEnum.superAdmin) return true;
  return owner.toString() === req.user?._id?.toString();
}

const uploadedAttachments = (req: Request): string[] => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  return files.map((file) => storedPath(file, "posts")).filter((path): path is string => Boolean(path));
}

class PostService {
  private userModel = new UserRepository(UserModel);
  private postModel = new PostRepository(PostModel);

  constructor() {}

  createPost = async (req: Request, res: Response): Promise<Response> => {
    let processedTags: string[] = [];
    if (req.body.tags?.length) {
      processedTags = req.body.tags.map((tag: any) => {
        if (typeof tag === 'object' && tag.userId) {
          return tag.userId;
        }
        return tag;
      });
    }

    if (
      processedTags.length &&
      (await this.userModel.find({ filter: { _id: { $in: processedTags } } })).length !==
        processedTags.length
    ) {
      throw new Notfound("Some of the mentioned users do not exist");
    }

    const attachments = uploadedAttachments(req);
    const author = req.user?._id;
    if (!author) {
      throw new ForbiddenException("You must be signed in to post");
    }

    const postData = {
      content: req.body.content,
      availability: req.body.availability,
      allowComments: req.body.allowComments,
      attachements: attachments,
      tags: processedTags as unknown as Types.ObjectId[],
      // the author always comes from the token, never from the request body
      createdBy: author,
    };

    const post = await this.postModel.create({ data: postData });
    await post.populate([{ path: "createdBy", select: authorFields }]);
    return res.status(201).json(post);
  };

  likePost = async (req: Request, res: Response): Promise<Response> => {
    const { postId } = req.params;

    if (!postId) {
      throw new Notfound("Post ID is required");
    }

    if (!Types.ObjectId.isValid(postId)) {
      throw new Notfound("Invalid Post ID format");
    }

    const existingPost = await this.postModel.findOne({ filter: { _id: new Types.ObjectId(postId) } });
    if (!existingPost) {
      throw new Notfound("Post not found");
    }

    // The liker is the authenticated user; a body userId is ignored.
    const userObjectId = new Types.ObjectId(req.user?._id);
    const isLiked = existingPost.likes?.some((likeId) => likeId.toString() === userObjectId.toString()) || false;

    const updatedPost = await this.postModel.findByIdAndUpdate({
      id: new Types.ObjectId(postId),
      update: isLiked ? { $pull: { likes: userObjectId } } : { $addToSet: { likes: userObjectId } },
      options: { new: true },
    });

    if (updatedPost) {
      await updatedPost.populate([{ path: "createdBy", select: authorFields }]);
    }

    return res.status(200).json({
      success: true,
      message: isLiked ? "Post unliked successfully" : "Post liked successfully",
      post: updatedPost,
      isLiked: !isLiked,
    });
  };

  updatePost = async (req: Request, res: Response): Promise<Response> => {
    const { postId } = req.params;

    if (!postId) {
      throw new Notfound("Post ID is required");
    }

    if (!Types.ObjectId.isValid(postId)) {
      throw new Notfound("Invalid Post ID format");
    }

    const existingPost = await this.postModel.findOne({
      filter: { _id: new Types.ObjectId(postId) }
    });

    if (!existingPost) {
      throw new Notfound("Post not found");
    }

    if (!isOwnerOrAdmin(req, existingPost.createdBy)) {
      throw new ForbiddenException("You are not authorized to update this post");
    }

    let processedTags: Types.ObjectId[] | undefined = undefined;
    if (req.body.tags?.length) {
      const tagIds: string[] = req.body.tags.map((tag: any) => {
        if (typeof tag === 'object' && tag.userId) {
          return tag.userId;
        }
        return tag;
      });

      if (
        tagIds.length &&
        (await this.userModel.find({ filter: { _id: { $in: tagIds } } })).length !== tagIds.length
      ) {
        throw new Notfound("Some of the mentioned users do not exist");
      }
      processedTags = tagIds as unknown as Types.ObjectId[];
    }

    // Only these fields can be edited, so a request cannot rewrite the author,
    // the likes or the moderation fields.
    const updateData: Record<string, unknown> = {};
    for (const field of ["content", "availability", "allowComments"] as const) {
      if (req.body[field] !== undefined) updateData[field] = req.body[field];
    }
    if (processedTags) updateData.tags = processedTags;
    const attachments = uploadedAttachments(req);
    if (attachments.length) updateData.attachements = attachments;

    const updatedPost = await this.postModel.findByIdAndUpdate({
      id: new Types.ObjectId(postId),
      update: updateData,
      options: { new: true },
    });

    if (updatedPost) {
      await updatedPost.populate([{ path: "createdBy", select: authorFields }]);
    }

    return res.status(200).json({
      success: true,
      message: "Post updated successfully",
      post: updatedPost
    });
  }

  postList = async (req: Request, res: Response): Promise<Response> => {
    const page = parseInt(req.query.page as string) || 1;
    const size = parseInt(req.query.size as string) || 5;
    const author = typeof req.query.userId === "string" ? req.query.userId : undefined;

    if (author && !Types.ObjectId.isValid(author)) {
      throw new Notfound("Invalid user id");
    }

    const filter = {
      ...(author ? { createdBy: new Types.ObjectId(author) } : {}),
      freezedAt: { $exists: false },
      $or: postAvailability(req),
    };

    const posts = await this.postModel.findcursor({
      filter,
      page,
      size,
      options: { populate: [{ path: "createdBy", select: authorFields }], sort: { createdAt: -1 } },
    });

    return res.status(200).json({
      success: true,
      message: "Posts retrieved successfully",
      ...posts
    });
  }

  getPostById = async (req: Request, res: Response): Promise<Response> => {
    const { postId } = req.params as unknown as { postId: Types.ObjectId };

    if (!postId) {
      throw new Notfound("Post ID is required");
    }
    if (!Types.ObjectId.isValid(postId)) {
      throw new Notfound("Invalid Post ID format");
    }

    const post = await this.postModel.findOne({
      filter: { _id: new Types.ObjectId(postId), freezedAt: { $exists: false }, $or: postAvailability(req) },
      options: {
        populate: [
          { path: "createdBy", select: authorFields },
          {
            path: "comments",
            populate: [
              { path: "createdBy", select: authorFields },
              { path: "reply", populate: { path: "createdBy", select: authorFields } },
            ],
          },
        ],
      },
    });

    if (!post) {
      throw new Notfound("Post not found");
    }

    return res.status(200).json({
      success: true,
      post
    });
  }

  freezePost = async (req: Request, res: Response): Promise<Response> => {
    const { postId } = req.params;

    if (!postId) {
      throw new Notfound("Post ID is required");
    }

    if (!Types.ObjectId.isValid(postId)) {
      throw new Notfound("Invalid Post ID format");
    }

    const existingPost = await this.postModel.findOne({
      filter: { _id: new Types.ObjectId(postId) }
    });
    if (!existingPost) {
      throw new Notfound("Post not found");
    }

    if (!isOwnerOrAdmin(req, existingPost.createdBy)) {
      throw new ForbiddenException("You are not authorized to delete this post");
    }

    const updatedPost = await this.postModel.findByIdAndUpdate({
      id: new Types.ObjectId(postId),
      update: {
        freezedBy: new Types.ObjectId(req.user?._id),
        freezedAt: new Date(),
        restoredAt: undefined,
        restoredBy: undefined
      },
      options: { new: true }
    });

    return res.status(200).json({
      success: true,
      message: "Post freezed successfully",
      post: updatedPost
    });
  }

  hardDeletePost = async (req: Request, res: Response): Promise<Response> => {
    const { postId } = req.params;

    if (!postId) {
      throw new Notfound("Post ID is required");
    }

    if (!Types.ObjectId.isValid(postId)) {
      throw new Notfound("Invalid Post ID format");
    }

    const existingPost = await this.postModel.findOne({
      filter: { _id: new Types.ObjectId(postId) }
    });
    if (!existingPost) {
      throw new Notfound("Post not found");
    }

    if (!isOwnerOrAdmin(req, existingPost.createdBy)) {
      throw new ForbiddenException("You are not authorized to delete this post");
    }

    await CommentModel.deleteMany({ postId: new Types.ObjectId(postId) });
    await PostModel.deleteOne({ _id: new Types.ObjectId(postId) });

    return res.status(200).json({
      success: true,
      message: "Post deleted permanently"
    });
  }

}

export default new PostService();
