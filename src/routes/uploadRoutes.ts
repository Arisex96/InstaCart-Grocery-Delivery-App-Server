import {v2 as cloudinary} from "cloudinary";
import multer from "multer";
import {Request,Response,NextFunction} from "express";
import express from "express";

const storage = multer.memoryStorage();
const upload = multer({storage});

const uploadRouter = express.Router();

uploadRouter.post("/",upload.single("image"),async(req:Request,res:Response,next:NextFunction)=>{

    try{
    if(!req.file){
        return res.status(400).json({message:"No file uploaded"});
    }
    const b64 = Buffer.from(req.file.buffer).toString("base64");
    const dataURI = `data:${req.file.mimetype};base64,${b64}`;

    const result = await cloudinary.uploader.upload(dataURI,{
        folder:"grocery-app",
        resource_type:"auto",
    });
    res.json({
        success:true,
        message:"File uploaded successfully",
        data:result,
    });
    }catch(error:any){
        return res.status(500).json({message:error.message});
    }
    
});

export default uploadRouter;