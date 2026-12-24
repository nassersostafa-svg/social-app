import { Router } from 'express'
import { authentication } from '../../middleware/authentication.middlewar'
import { validation } from '../../middleware/validation.middleware'
import { cloudFileUpload, fileValidation, storaeEnum } from '../../utils/multer/cloud.multer'
import * as validators from './post.validation'
import postService from './post.service'
import commentRouter from '../comment/comment.controller'
const router=Router()

router.use("/:postId/comment",authentication(),commentRouter)
router.get("/",authentication(),validation(validators.postListQuery),postService.postList)
router.get("/:postId",authentication(),postService.getPostById)
router.post(
    "/add",
    authentication(),
    cloudFileUpload({
        validation:fileValidation.image,
        storageApproach:storaeEnum.disk,
        folder:"posts",
        maxCount:2,
        maxSizeMB:5
    }).array("attachments",2),
    validation(validators.createPost),
    postService.createPost
)
router.patch("/like/:postId",authentication(),validation(validators.likePost),postService.likePost)
router.patch("/freeze/:postId",authentication(),validation(validators.likePost),postService.freezePost)
router.patch("/:postId",authentication(),validation(validators.updatePost),postService.updatePost)
router.delete("/hard/:postId",authentication(),validation(validators.likePost),postService.hardDeletePost)

export default router
