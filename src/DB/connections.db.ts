import{connect} from "mongoose"
import { UserModel } from "./model/User.model";
const connectDB=async():Promise<void>=>{
    try{
  const result = await connect(process.env.DB_URL as string,{
    serverSelectionTimeoutMS:3000
  })
  await UserModel.syncIndexes()
  console.log(`DB CONNECTED (${Object.keys(result.models).length} models)`);

    }catch(error){
        console.log("DB CONNECTION ERROR",error);
        // the API is useless without a database, so fail loudly instead of
        // serving requests that all return empty results
        throw error
    }
}
export default connectDB
